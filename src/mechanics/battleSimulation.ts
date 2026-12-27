// battleSimulation.ts -- the chance to win a fight in the season or a league.
//
// Builds both sides from the game's raw data and walks through every course
// the fight can take. What the model is based on and what was measured
// against real fights: docs/reference/bdsm-battle-simulator.md.
//
// Used by: seasonArena.ts, features/league, features/team/leagueScore.ts

import { logHHAuto } from '../core/log/log';
import type { FighterData, FighterTeam } from '../game/types/FighterTypes';
import { BDSMPlayer } from "./BDSMPlayer";
import type { FightBonuses, Tier4Skill, Tier5Skill } from "./BDSMPlayer";
import { BDSMSimu } from "./BDSMSimu";

/** One of the two ways a hit can come out. */
interface AttackOutcome {
    probability: number;
    damageAmount: number;
}

/** What getSkillPercentage reads of a team. */
interface SkilledTeam {
    girls: { skills: Record<string, { skill: { percentage_value: number | null } } | undefined> }[];
}

/**
 * Elemental advantage lookup tables.
 * - `chance`: elements that grant a crit-chance bonus when facing the listed counter.
 * - `egoDamage`: elements that grant ego (HP) and attack bonuses when facing the listed counter.
 */
const ELEMENT_ADVANTAGES: { chance: Record<string, string>; egoDamage: Record<string, string> } =
{
    chance: {
        darkness: 'light',
        light: 'psychic',
        psychic: 'darkness'
    },
    egoDamage: {
        fire: 'nature',
        nature: 'stone',
        stone: 'sun',
        sun: 'water',
        water: 'fire'
    }
};

/**
 * Extract synergy multipliers from a team object. Each element type
 * provides a different combat bonus (crit damage, crit chance, defense
 * reduction, or heal-on-hit).
 */
export function readFightBonuses(team: Pick<FighterTeam, "synergies">): FightBonuses {
    // A missing element throws a TypeError here.
    const multiplierOf = (element: string) =>
        team.synergies.find(({element: {type}})=>type===element)!.bonus_multiplier;
    return {
        critDamage: multiplierOf('fire'),
        critChance: multiplierOf('stone'),
        defReduce: multiplierOf('sun'),
        healOnHit: multiplierOf('water')
    }
}

/**
 * Build BDSMPlayer models for the player and opponent from raw game data.
 * Applies league-specific domination bonuses when `inLeague` is true,
 * since league fights apply elemental ego/attack bonuses while other
 * modes do not.
 *
 * @returns Object with `player`, `opponent` BDSMPlayer instances
 *          and the computed `dominanceBonuses`.
 */
export function createBattlePlayers(inHeroData: FighterData, opponentData: FighterData, inLeague=false)
{
    // player stats
    const playerAtk = inHeroData.damage;
    const playerEgo = inHeroData.remaining_ego;
    const playerDef = inHeroData.defense;
    const playerCrit = inHeroData.chance;

    const playerElements:string[] = [];
    inHeroData.team.theme_elements.forEach((el) => playerElements.push(el.type));
    const playerBonuses = readFightBonuses(inHeroData.team);

    const opponentAtk = opponentData.damage;
    const opponentEgo = opponentData.remaining_ego;
    const opponentDef = opponentData.defense;
    const opponentCrit = opponentData.chance;

    const opponentElements:string[] = [];
    opponentData.team.theme_elements.forEach((el) => opponentElements.push(el.type));

    const opponentBonuses = readFightBonuses(opponentData.team);
    const dominanceBonuses = calculateDominationBonuses(playerElements, opponentElements);

    const player = new BDSMPlayer(
        inLeague ? playerEgo * (1+dominanceBonuses.player.ego) : playerEgo,
        inLeague ? playerAtk * (1+dominanceBonuses.player.attack) : playerAtk,
        opponentDef,
        calculateCritChanceShare(playerCrit, opponentCrit) + dominanceBonuses.player.chance + playerBonuses.critChance,
        playerBonuses,
        estimateTier4SkillValue(inHeroData.team.girls),
        estimateTier5SkillValue(inHeroData.team.girls),
        inHeroData.nickname
    );
    const opponent = new BDSMPlayer(
        opponentEgo,
        opponentAtk,
        inLeague ? playerDef * (1-opponentBonuses.defReduce) : playerDef,
        calculateCritChanceShare(opponentCrit, playerCrit) + dominanceBonuses.opponent.chance + opponentBonuses.critChance,
        opponentBonuses,
        estimateTier4SkillValue(opponentData.team.girls),
        estimateTier5SkillValue(opponentData.team.girls),
        opponentData.nickname
    );
    return {player:player, opponent:opponent, dominanceBonuses:dominanceBonuses}
}

let _player: BDSMPlayer;
let _opponent: BDSMPlayer;
let _runs: number;

// Work budget for the recursion below. It walks every crit/no-crit path of
// both sides, so the tree is exponential in the number of exchanges a fight
// needs: measured, 13 ms at 10 exchanges, 425 ms at 14, 2.7 s at 16, 17.5 s at
// 18, past 90 s at 20. maxAllowedTurns bounds the depth but not the work --
// four branches per round means depth 50 is 4^50 nodes.
//
// A normal fight visits ~1,200 nodes and never comes near the budget, so its
// result is exact and unchanged. Only a fight that would otherwise block the
// tab reaches the limit, and then the branch that hit it returns an even
// split rather than an answer the simulation has not earned.
const MAX_SIMULATION_NODES = 200_000;
let _nodes = 0;

// Memo for playerTurn. Two branches that reach the same state from different
// crit histories continue identically, so the second one is answered from the
// map and the tree collapses from exponential to polynomial: an 18-exchange
// fight goes from 20.5 s to single-digit milliseconds, exactly, and the work
// budget above never has to fire on it. Without this the budget would answer
// such a fight at roughly 51% where the truth is 61% -- measured -- because
// most of its probability mass would sit in branches the budget cut.
//
// The key carries every value the rest of the fight depends on, `turns`
// included: calculateDmg raises attack and defence to the power of `turns`, so
// the same ego pair one round later is a different state. That is why the
// `_cache[playerHP][opponentHP]` sketch that stood here had to stay switched
// off -- keyed on the ego pair alone it would answer with a foreign result.
//
// It only pays while damage per turn is constant, which is the case without a
// tier-4 damage or defence bonus on either side. With such a bonus the damage
// differs per turn, ego values stop colliding, and the map is pure overhead:
// 290.5 ms against 291.7 ms for the same fight. _memoEnabled therefore leaves
// that case on the plain recursion, where the budget is what bounds it.
let _memo: Map<string, BDSMSimu> = new Map();
let _memoEnabled = false;

/**
 * Run a full probabilistic battle simulation between two players.
 *
 * Recursively explores every possible turn outcome (base hit vs. critical hit)
 * for both sides, weighting each branch by its probability. Returns the
 * aggregate win/loss probability and a distribution of expected league points.
 *
 * A fight that does not resolve -- 50 rounds deep, or the work budget of
 * MAX_SIMULATION_NODES spent -- comes out at 50%: the branch that ran out
 * returns an even split, so a fight where every branch runs out is reported
 * as undecided rather than abandoned. The result always carries `points`.
 *
 * @param player   - The attacker (hero) model.
 * @param opponent - The defender model.
 * @param debugEnabled - When true, logs simulation details.
 * @returns BDSMSimu with win/loss probabilities, point distribution, and scoreClass.
 */
export function calculateBattleProbabilities(player: BDSMPlayer, opponent: BDSMPlayer, debugEnabled: boolean = false):BDSMSimu {

    if (debugEnabled) {
        logHHAuto('Running simulation against' + opponent.name);
    }

    _player = player;
    _opponent = opponent;
    _runs = 0;
    _nodes = 0;
    _memo = new Map();
    _memoEnabled = player.tier4.dmg === 0 && opponent.tier4.dmg === 0
        && player.tier4.def === 0 && opponent.tier4.def === 0;

    const setup = (x: BDSMPlayer) => {
        x.critMultiplier = 2 + x.bonuses.critDamage;
        x.hp = Math.ceil(x.hp);
    }

    setup(_player);
    setup(_opponent);

    _player.playerShield = (_player.tier5.id === 12) ? _player.tier5.value * player.hp : 0;
    _opponent.opponentShield = 0;

    _player.stunned = 0;
    _opponent.stunned = (_player.tier5.id === 11) ? 2 : 0;

    _player.reflect = (_player.tier5.id === 13) ? 2 : 0;
    _opponent.reflect = 0;

    let ret;
    try {
        // start simulation from player's turn
        ret = playerTurn(_player.hp, _opponent.hp, _player.playerShield, _opponent.opponentShield, _player.stunned, _opponent.stunned, _player.reflect, _opponent.reflect, 1);
    } catch (error) {
        const { errName, message } = error as { errName?: string; message?: string };
        logHHAuto(`An error occurred during the simulation against ${_opponent.name}`, errName, message);
        return {} as BDSMSimu;
    }

    const sum = ret.win + ret.loss;
    ret.win /= sum;
    ret.loss /= sum;
    ret.scoreClass = ret.win>0.9?'plus':ret.win<0.5?'minus':'close';

    if (debugEnabled) {
        logHHAuto(`Ran ${_runs} simulations against ${_opponent.name}; aggregated win chance: ${ret.win * 100}%`);
    }

    return ret;

    function calculateDmg(x: BDSMPlayer, turns: number) {
        // A hit never does negative damage. Unclamped, an attack below the
        // defender's defence came out negative, and the shield and reflect
        // updates below (`shield - damageAmount`) then grew the shield instead
        // of leaving it alone -- by more on the crit branch, which also kept
        // the memo from collapsing a stalemate. The damage line already clamps
        // at 0 (`Math.max(0, damageAmount - shield)`), so this is what the
        // simulation meant; the game's own floor for such a hit is not measured.
        const dmg = Math.max(0, x.atk * (1 + x.tier4.dmg) ** turns - x.adv_def * (1 + x.tier4.def) ** turns);

        return {
            baseAtk : {
                probability: 1 - x.critchance,
                damageAmount: Math.ceil(dmg)
            },
            critAtk : {
                probability: x.critchance,
                damageAmount: Math.ceil(dmg * x.critMultiplier)
            }
        }
    }

    function mergeResult(x: BDSMSimu, xProbability: number, y: BDSMSimu, yProbability: number): BDSMSimu {
        const points: Record<string, number> = {};
        Object.entries(x.points).map(([point, probability]): [string, number] => [point, probability * xProbability])
            .concat(Object.entries(y.points).map(([point, probability]): [string, number] => [point, probability * yProbability]))
            .forEach(([point, probability]) => {
            points[point] = (points[point] || 0) + probability
        });

        const win = x.win * xProbability + y.win * yProbability;
        const loss = x.loss * xProbability + y.loss * yProbability;

        return {points, win, loss} as BDSMSimu;
    }

    function playerTurn(playerHP: number, opponentHP: number, playerShield: number, opponentShield: number, playerStunned: number, opponentStunned: number, playerReflect: number, opponentReflect: number, turns: number): BDSMSimu {
        // A fight the simulation cannot finish -- 50 rounds deep, or the work
        // budget spent -- ends this branch at an even split instead of an
        // answer. Every leaf being an even split makes the whole fight come
        // out at 50%, which is what an undecided fight is worth; a fight where
        // only some branches run long keeps the outcome of the ones that did
        // resolve. The two point values are the ones the win and loss leaves
        // below use, each carrying half the weight, so expectedValue stays
        // meaningful.
        //
        // This replaces a `throw new Error()` that unwound the whole
        // simulation to the try/catch in calculateBattleProbabilities, which
        // returned an empty {} -- and the league read simu.points on that stub
        // without checking. The TypeError landed in an async function nobody
        // awaits, so the league list stopped filling in at the first opponent
        // whose fight ran long.
        const maxAllowedTurns = 50;
        if (turns > maxAllowedTurns || ++_nodes > MAX_SIMULATION_NODES) {
            const winPoint = Math.min(25, 15 + Math.ceil(10 * playerHP / _player.hp));
            const lossPoint = Math.max(3, 3 + Math.ceil(10 * (_opponent.hp - opponentHP) / _opponent.hp));
            const points: { [point: number]: number } = { [winPoint]: 0.5 };
            points[lossPoint] = (points[lossPoint] || 0) + 0.5;
            _runs += 1;
            return { points, win: 0.5, loss: 0.5 } as BDSMSimu;
        }


        let memoKey = '';
        if (_memoEnabled) {
            memoKey = playerHP + '|' + opponentHP + '|' + playerShield + '|' + opponentShield
                + '|' + playerStunned + '|' + opponentStunned + '|' + playerReflect
                + '|' + opponentReflect + '|' + turns;
            const memoHit = _memo.get(memoKey);
            if (memoHit !== undefined) return memoHit;
        }

        //Simulate base attack and critical attack
        const { baseAtk, critAtk } = calculateDmg(_player, turns);
        const baseAtkResult = playerAttack(playerHP, opponentHP, playerShield, opponentShield, playerStunned, opponentStunned, playerReflect, opponentReflect, baseAtk, turns);
        const critAtkResult = playerAttack(playerHP, opponentHP, playerShield, opponentShield, playerStunned, opponentStunned, playerReflect, opponentReflect, critAtk, turns);

        const mergedResult = mergeResult(baseAtkResult, baseAtk.probability, critAtkResult, critAtk.probability);

        if (_memoEnabled) _memo.set(memoKey, mergedResult);

        return mergedResult;
    }

    function playerAttack(playerHP: number, opponentHP: number, playerShield: number, opponentShield: number, playerStunned: number, opponentStunned: number, playerReflect: number, opponentReflect: number, attack: AttackOutcome, turns: number): BDSMSimu {
        if (playerStunned > 0) {
            playerStunned -= 1;

            //Opponent attack
            return opponentTurn(playerHP, opponentHP, playerShield, opponentShield, playerStunned, opponentStunned, playerReflect, opponentReflect, turns);
        }

        //Damage
        const playerDamage = Math.max(0, (attack.damageAmount - opponentShield));
        opponentHP -= playerDamage;
        opponentShield = Math.max(0, opponentShield - attack.damageAmount);

        //Tier 5 skill : Player Execute
        if (_player.tier5.id === 14) {
            const opponentHPRate = opponentHP / _opponent.hp;
            if (opponentHPRate <= _player.tier5.value) opponentHP = 0;
        }

        //Tier 5 skill : Opponent Reflect
        const opponentReflectDmg = (opponentReflect > 0 && opponentHP > 0) ? Math.ceil(_opponent.tier5.value * attack.damageAmount) : 0;
        playerHP -= Math.max(0, (opponentReflectDmg - playerShield));
        playerShield = Math.max(0, playerShield - opponentReflectDmg);
        opponentReflect -= 1;

        const playerHeal = Math.ceil(_player.bonuses.healOnHit * playerDamage);
        playerHP = Math.min(_player.hp, playerHP + playerHeal);

        //Check win
        if (opponentHP <= 0) {
            const point = Math.min(25, 15 + Math.ceil(10 * playerHP / _player.hp));
            _runs += 1;
            return { points: { [point]: 1 }, win: 1, loss: 0 } as BDSMSimu;
        }
        else {
            //Opponent attack
            return opponentTurn(playerHP, opponentHP, playerShield, opponentShield, playerStunned, opponentStunned, playerReflect, opponentReflect, turns);
        }
    }

    function opponentTurn(playerHP: number, opponentHP: number, playerShield: number, opponentShield: number, playerStunned: number, opponentStunned: number, playerReflect: number, opponentReflect: number, turns: number): BDSMSimu {
        if (turns === 1) {
            playerStunned = (_opponent.tier5.id === 11) ? 2 : 0;
            opponentShield = (_opponent.tier5.id === 12) ? (_opponent.tier5.value * _opponent.hp) : 0;
            opponentReflect = (_opponent.tier5.id === 13) ? 2 : 0;
        }

        //Simulate base attack and critical attack
        const { baseAtk, critAtk } = calculateDmg(_opponent, turns);
        const baseAtkResult = opponentAttack(playerHP, opponentHP, playerShield, opponentShield, playerStunned, opponentStunned, playerReflect, opponentReflect, baseAtk, turns);
        const critAtkResult = opponentAttack(playerHP, opponentHP, playerShield, opponentShield, playerStunned, opponentStunned, playerReflect, opponentReflect, critAtk, turns);

        const mergedResult = mergeResult(baseAtkResult, baseAtk.probability, critAtkResult, critAtk.probability);

        return mergedResult;
    }

    function opponentAttack(playerHP: number, opponentHP: number, playerShield: number, opponentShield: number, playerStunned: number, opponentStunned: number, playerReflect: number, opponentReflect: number, attack: AttackOutcome, turns: number): BDSMSimu {
        if (opponentStunned > 0) {
            opponentStunned -= 1;

            //Next turn
            turns += 1;
            return playerTurn(playerHP, opponentHP, playerShield, opponentShield, playerStunned, opponentStunned, playerReflect, opponentReflect, turns);
        }

        //Damage
        const opponentDamage = Math.max(0, (attack.damageAmount - playerShield));
        playerHP -= opponentDamage;
        playerShield = Math.max(0, playerShield - attack.damageAmount);

        //Tier 5 skill : Opponent Execute
        if (_opponent.tier5.id === 14) {
            const playerHPRate = playerHP / _player.hp;
            if (playerHPRate <= _opponent.tier5.value) playerHP = 0;
        }

        //Tier 5 skill : Player Reflect
        const playerReflectDmg = (playerReflect > 0 && playerHP > 0) ? Math.ceil(_player.tier5.value * attack.damageAmount) : 0
        opponentHP -= Math.max(0, (playerReflectDmg - opponentShield));
        opponentShield = Math.max(0, opponentShield - playerReflectDmg);
        playerReflect -= 1;

        const opponentHeal = Math.ceil(_opponent.bonuses.healOnHit * opponentDamage);
        opponentHP = Math.min(_opponent.hp, opponentHP + opponentHeal);

        //Check loss
        if (playerHP <= 0) {
            const point = Math.max(3, 3 + Math.ceil(10 * (_opponent.hp - opponentHP) / _opponent.hp));
            _runs += 1;
            return { points: { [point]: 1 }, win: 0, loss: 1 } as BDSMSimu;
        }
        else {
            //Next turn
            turns += 1;
            return playerTurn(playerHP, opponentHP, playerShield, opponentShield, playerStunned, opponentStunned, playerReflect, opponentReflect, turns);
        }
    }
}

/**
 * Estimate tier-4 skill bonuses from skill_tiers_info.
 * The exact skill data is not always available from the API, so we estimate
 * based on the number of skill points invested (0.2% per point for damage).
 */
function estimateTier4SkillValue(teamGirlsArray: FighterTeam["girls"]): Tier4Skill {
    const skill_tier_4 = { dmg: 0, def: 0 };

    teamGirlsArray.forEach((girl) => {
            if (girl.skill_tiers_info[4]) skill_tier_4.dmg += girl.skill_tiers_info[4].skill_points_used! * 0.002;
        })
    return skill_tier_4;
}

/**
 * Estimate the tier-5 (leader) skill from the first girl's element.
 * Tier-5 skills are element-dependent:
 *   - sun/darkness  -> Stun (id 11)
 *   - stone/light   -> Shield (id 12)
 *   - psychic/nature -> Reflect (id 13)
 *   - fire/water    -> Execute (id 14)
 * Values are estimated from skill points invested since exact data may be unavailable.
 */
function estimateTier5SkillValue(teamGirlsArray: FighterTeam["girls"]): Tier5Skill {
    const skill_tier_5 = { id: 0, value: 0 };
    const girl = teamGirlsArray[0];

    const skill5_girl = girl.skill_tiers_info[5];
    if (skill5_girl) {
        const skill5_girl_element = girl.girl.element_data.type;
        //Stun
        if (skill5_girl_element === 'sun' || skill5_girl_element === 'darkness') {
            skill_tier_5.id = 11;
            skill_tier_5.value = skill5_girl.skill_points_used! * 0.07;
        }
        //Shield
        else if (skill5_girl_element === 'stone' || skill5_girl_element === 'light') {
            skill_tier_5.id = 12;
            skill_tier_5.value = skill5_girl.skill_points_used! * 0.08;
        }
        //Reflect
        if (skill5_girl_element === 'psychic' || skill5_girl_element === 'nature') {
            skill_tier_5.id = 13;
            skill_tier_5.value = skill5_girl.skill_points_used! * 0.2;
        }
        //Execute
        if (skill5_girl_element === 'fire' || skill5_girl_element === 'water') {
            skill_tier_5.id = 14;
            skill_tier_5.value = skill5_girl.skill_points_used! * 0.08;
        }
    }
    return skill_tier_5;
}

/**
 * Calculate elemental domination bonuses for both sides.
 * Each element on team A that dominates a matching element on team B
 * grants +10% ego, +10% attack, or +20% crit chance depending on the
 * advantage type (egoDamage vs. chance).
 */
export function calculateDominationBonuses(playerElements: string[], opponentElements: string[]) {
    const bonuses: Record<string, { ego: number; attack: number; chance: number }> = {
        player: {
            ego: 0,
            attack: 0,
            chance: 0
        },
        opponent: {
            ego: 0,
            attack: 0,
            chance: 0
        }
    };

    [
        {a: playerElements, b: opponentElements, k: 'player'},
        {a: opponentElements, b: playerElements, k: 'opponent'}
    ].forEach(({a,b,k})=>{
        a.forEach((element) => {
            if (ELEMENT_ADVANTAGES.egoDamage[element] && b.includes(ELEMENT_ADVANTAGES.egoDamage[element])) {
                bonuses[k].ego += 0.1
                bonuses[k].attack += 0.1
            }
            if (ELEMENT_ADVANTAGES.chance[element] && b.includes(ELEMENT_ADVANTAGES.chance[element])) {
                bonuses[k].chance += 0.2
            }
        })
    })

    return bonuses
}

/**
 * Calculate the base crit chance from the harmony stat ratio.
 * Crit chance is 30% of the player's share of total harmony.
 */
export function calculateCritChanceShare(ownHarmony: number, otherHarmony: number)
{
    return 0.3*ownHarmony/(ownHarmony+otherHarmony)
}

/**
 * Sum a specific skill's percentage_value across all girls in a team.
 * Returns 1 + (total percentage / 100), suitable for use as a multiplier.
 */
export function getSkillPercentage(team: SkilledTeam, id: number) {
    return 1 + (team.girls.map((e) => e.skills[id]?.skill.percentage_value ?? 0).reduce((a, b) => a + b, 0) / 100);
}