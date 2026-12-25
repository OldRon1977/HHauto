// TeamSelectionService.ts -- Pure helpers behind the team selection rubrics
// of the Team optimization popup on the edit-team page: three groups (this
// week by stats, this week against the open league opponents, next week by
// stats), each as the best team now and the possibly best one.
//
// Why a wider candidate set: the builder ranks girls by caracs_sum, which
// weighs carac1, carac2 and carac3 alike, and so does the game's team
// calculation (below). What caracs_sum misses is the element synergy and the
// Tier-3 trait bonus; one round of single swaps around the stat-sum pick
// finds girls who win on those.
//
// Why every element mix: the team model reads the girls only through the sum
// of their caracs, the count per element and Tier 3. For one count per
// element the strongest girls of each element give the largest sum, so the
// leader plus every split of positions 2-7 over the elements, each filled
// with its strongest girls, holds the best team of every mix
// (buildElementMixes). Single swaps and the builder's one-element themes do
// not reach a mix of two stacks: on an account whose doubly blessed
// legendaries outsum single-blessed mythics, seven mythics with three
// darkness and three fire scored 1.2 % above the proposal and were no
// candidate.
//
// Why the opponents are weighed by open fights: a league opponent can be
// fought exactly three times. One who has been fought three times no longer
// matters for the team, one with a single fight left matters a third.
//
// The team stats: the game's own calculation (team_calculate_caracs) is, per
// stat, linear in the sum of the seven girls' caracs, times the element
// synergy of that stat:
//
//   stat = (a + b x sum of carac1..3) x (1 + synergy)     damage also x (1 + Tier 3)
//
// Measured on two games, 200 and 70 teams of girls without gear: within
// 0.06 % and 0.09 %; carac1, carac2 and carac3 count alike, the hero class
// does not enter. a and b belong to the account and its boosters (the hero's
// stats, the boosters active) -- measured, an expiring booster moved ego by
// 18 % -- so they are fitted on teams the game calculates when the popup
// needs them (fitTeamModel), not fixed. Harmony (chance) does not depend on
// the girls (slope 0). Gear does not fit this formula: an item adds ego,
// damage and defense of its own on top of its caracs, with resonance -- the
// calibration teams therefore hold no girl with gear.
//
// With the model the girls can be scored in a state the game cannot
// calculate: without their gear and skills (BaseStatsService), fully
// developed, or with next week's blessings.
//
// Depends on: mechanics/battleSimulation.ts (league fight simulation), TeamEvaluationService.ts (synergies)
// Used by: TeamSelectionPopup.ts

import { nowMs } from '../core/clock';
import { calculateBattleProbabilities, createBattlePlayers } from '../mechanics/battleSimulation';
import { TeamCaracs, TeamEvaluationService, ElementCounts } from './TeamEvaluationService';
import { ElementType, GirlData, TeamScoringService } from './TeamScoringService';

/** Girls per team. */
const TEAM_SIZE = 7;

/**
 * Relative difference below which two scores -- or two girls' stat sums --
 * count as equal. Reading a girl's stats back from her caracs leaves float
 * noise: measured on a live account, two girls the game shows with the same
 * stats (24,828) differed by 0.006 (2.4e-7), and their teams by 5.4e-8 in
 * effective power. One stat point is about 4e-5 of a girl's sum and 5e-6 of
 * a team's, so a real difference stays above this bound. With the former
 * 1e-9 the noise counted as better: the popup proposed one of the two girls
 * over the other, and the gear tie-break did not see them as equal.
 */
export const SAME_SCORE = 1e-6;

/** Swap partners tried per position around the stat-sum pick. */
export const SWAP_ALTERNATIVES = 15;

/** A league opponent can be fought this many times per league week. */
export const FIGHTS_PER_OPPONENT = 3;

const ELEMENTS: ElementType[] = ['fire', 'water', 'nature', 'stone', 'sun', 'darkness', 'light', 'psychic'];

/** Element whose team synergy multiplies each stat (game `synergies` payload). */
const STAT_SYNERGY: Record<keyof TeamCaracs, ElementType> = {
    ego: 'nature',
    damage: 'darkness',
    defense: 'light',
    chance: 'psychic',
};

/** Calibration teams the game calculates for the team model. */
export const CALIBRATION_TEAMS = 10;

/** Skill tiers as the game sends them, reduced to the points used. */
export type SkillTiers = Record<string, { skill_points_used?: number } | undefined>;

/** One side of a league fight in the shape createBattlePlayers reads. */
export interface FighterData {
    damage: number;
    defense: number;
    remaining_ego: number;
    chance: number;
    nickname?: string;
    team: {
        theme_elements: { type: string }[];
        synergies: { element: { type: string }; bonus_multiplier: number }[];
        girls: { skill_tiers_info: SkillTiers; girl: { element_data: { type: string } } }[];
    };
}

/** What the simulator needs from one opponent, nothing more. */
export interface SnapshotOpponent {
    openFights: number;
    player: FighterData;
}

/** Per stat: stat = (a + b x carac sum) x (1 + synergy); harmony has no slope. */
export interface TeamStatModel {
    ego: [number, number];
    damage: [number, number];
    defense: [number, number];
    chance: [number, number];
}

/** What the team model reads of a team: the stat sum, the elements, the Tier-3 bonus. */
export interface TeamInputs {
    sum: number;
    counts: ElementCounts;
    tier3: number;
}

/**
 * How far a team's effective power lies from another's, as fractions
 * (-0.0137 = 1.37 % less), split by the model input that causes it: each part
 * changes that one input and keeps the other two. The effective power is a
 * product of the three, so the parts multiply to the total within rounding
 * (1 + total ~ (1 + stats) x (1 + elements) x (1 + tier3)).
 */
export interface PowerBreakdown {
    total: number;
    stats: number;
    elements: number;
    tier3: number;
}

/** One team the game calculated, reduced to what the model is fitted on. */
export interface CalibrationSample {
    /** Sum of carac1..3 over the seven girls, as the game holds them today. */
    sum: number;
    counts: ElementCounts;
    /** Tier-3 bonus the girls hold today (it sits in the measured damage). */
    tier3: number;
    caracs: TeamCaracs;
}

export interface OpponentScore {
    /** Expected league points over all open fights. */
    points: number;
    /** Win chance averaged over the open fights. */
    winChance: number;
    /** Open fights the score covers. */
    fights: number;
}

export class TeamSelectionService {

    /** Order-independent identity of a team. */
    static teamKey(ids: number[]): string {
        return [...ids].sort((a, b) => a - b).join(',');
    }

    /**
     * The leader plus, for every split of positions 2-7 over the elements,
     * the strongest girls of each element by caracs_sum. A split asking more
     * girls of an element than the pool holds is left out. Within the team
     * the girls stand strongest first.
     */
    static buildElementMixes(leaderId: number, pool: GirlData[]): number[][] {
        const slots = TEAM_SIZE - 1;
        const byElement = new Map<ElementType, GirlData[]>();
        for (const g of pool) {
            if (g.id_girl === leaderId) continue;
            const list = byElement.get(g.element) ?? [];
            list.push(g);
            byElement.set(g.element, list);
        }
        const elements = [...byElement.keys()];
        for (const list of byElement.values()) {
            list.sort((a, b) => TeamScoringService.caracsSum(b) - TeamScoringService.caracsSum(a));
        }
        const out: number[][] = [];
        const counts: number[] = new Array(elements.length).fill(0);
        const walk = (index: number, left: number): void => {
            if (index === elements.length - 1) {
                if (left > byElement.get(elements[index])!.length) return;
                counts[index] = left;
                const girls = elements.flatMap((e, i) => byElement.get(e)!.slice(0, counts[i]))
                    .sort((a, b) => TeamScoringService.caracsSum(b) - TeamScoringService.caracsSum(a));
                out.push([leaderId, ...girls.map(g => g.id_girl)]);
                return;
            }
            const most = Math.min(left, byElement.get(elements[index])!.length);
            for (let n = 0; n <= most; n++) {
                counts[index] = n;
                walk(index + 1, left - n);
            }
        };
        if (elements.length > 0) walk(0, slots);
        return out;
    }

    /**
     * Single swaps from `start` until none improves the score: each round
     * tries every girl of `pool` in each of the positions 2-7 and every girl
     * of `leaders` in position 1, and keeps the best swap of the round.
     *
     * Why: the candidates fix the leader by the leader rule and take, within
     * an element, the strongest girls by caracs_sum -- among girls of equal
     * stats in whatever order they come. Both ignore the Tier-3 trait. On a
     * live account the leader rule took a red-eyed Mythic over a blue-eyed
     * one 13 caracs weaker, which cost the blue-eyed fire and darkness girls
     * their Tier-3 matches; the player's hand-built team stood 2.1 % above
     * every one of 1,782 candidates. The search from the stat-sum pick and
     * the one from the hand-built team ended on the same team, after one to
     * four rounds, on two games.
     *
     * The thread is handed back to the page every `sliceMs`.
     */
    static async improveBySwaps(
        start: number[],
        pool: number[],
        leaders: number[],
        score: (ids: number[]) => number,
        maxRounds: number = 20,
        sliceMs: number = 25,
    ): Promise<{ ids: number[]; score: number; rounds: number }> {
        let current = [...start];
        let currentScore = score(current);
        let rounds = 0;
        let sliceStart = nowMs();
        for (; rounds < maxRounds; rounds++) {
            let bestIds: number[] | null = null;
            let bestScore = currentScore;
            const inTeam = new Set(current);
            for (let pos = 0; pos < current.length; pos++) {
                for (const id of pos === 0 ? leaders : pool) {
                    if (inTeam.has(id)) continue;
                    const team = [...current];
                    team[pos] = id;
                    const s = score(team);
                    if (s > bestScore * (1 + SAME_SCORE)) { bestScore = s; bestIds = team; }
                    if (nowMs() - sliceStart >= sliceMs) {
                        await TeamSelectionService.yieldToPage();
                        sliceStart = nowMs();
                    }
                }
            }
            if (!bestIds) break;
            current = bestIds;
            currentScore = bestScore;
        }
        return { ids: current, score: currentScore, rounds };
    }

    /**
     * Every team that differs from `base` in one of the positions 2-7, the
     * swap partner taken from the `alternatives` strongest girls of the pool
     * by caracs_sum that are not in the team. Position 1 stays: the leader
     * rule (Mythic with the Tier-5 Shield first) is not up for trade.
     */
    static buildSwapNeighbours(base: number[], pool: GirlData[], alternatives: number = SWAP_ALTERNATIVES): number[][] {
        const inTeam = new Set(base);
        const partners = pool
            .filter(g => !inTeam.has(g.id_girl))
            .sort((a, b) => TeamScoringService.caracsSum(b) - TeamScoringService.caracsSum(a))
            .slice(0, alternatives)
            .map(g => g.id_girl);
        const out: number[][] = [];
        for (let pos = 1; pos < base.length; pos++) {
            for (const partner of partners) {
                const team = [...base];
                team[pos] = partner;
                out.push(team);
            }
        }
        return out;
    }

    /**
     * Open fights against one opponent: the `null` entries of his
     * match_history record. Counted here rather than through
     * LeagueHelper.numberOfFightAvailable, which answers 1 for every
     * opponent while autoLeaguesForceOneFight is on -- right for the fight
     * loop, wrong for a count.
     */
    static openFights(history: unknown[] | undefined | null): number {
        if (!Array.isArray(history)) return 0;
        const open = history.filter(entry => entry === null || entry === undefined).length;
        return Math.max(0, Math.min(FIGHTS_PER_OPPONENT, open));
    }

    /** Element histogram of the girls. */
    static countElements(girls: GirlData[]): ElementCounts {
        return TeamEvaluationService.countElements(girls.map(g => g.element));
    }

    /**
     * The shape createBattlePlayers reads for our side, built from
     * the stats the game calculated for the team: team and harem synergy per
     * element, the theme from three girls of one element on, and the girls'
     * skill tiers for the Tier-4/Tier-5 estimate (leader first).
     */
    static buildHeroFighter(caracs: TeamCaracs, girls: GirlData[], harem: Record<ElementType, number>): FighterData {
        const counts = TeamSelectionService.countElements(girls);
        return {
            damage: caracs.damage,
            defense: caracs.defense,
            chance: caracs.chance,
            remaining_ego: caracs.ego,
            nickname: '',
            team: {
                theme_elements: ELEMENTS.filter(e => (counts[e] || 0) >= 3).map(type => ({ type })),
                synergies: ELEMENTS.map(e => ({
                    element: { type: e },
                    bonus_multiplier: TeamEvaluationService.getSynergy(counts, e, harem),
                })),
                girls: girls.map(g => ({
                    skill_tiers_info: (g.skill_tiers_info || {}) as SkillTiers,
                    girl: { element_data: { type: g.element } },
                })),
            },
        };
    }

    /** Expected league points and win chance of one simulated fight. */
    static simulateFight(hero: FighterData, opponent: FighterData): { points: number; win: number } {
        const players = createBattlePlayers(hero, opponent, true);
        // BDSMSimu declares points as number[]; at runtime it is a map from
        // point value to probability (see bdsm-battle-simulator.md).
        const simu = calculateBattleProbabilities(players.player, players.opponent) as unknown as
            { points?: Record<string, number>; win?: number } | undefined;
        let points = 0;
        if (simu && simu.points) {
            for (const [value, probability] of Object.entries(simu.points)) {
                points += Number(value) * Number(probability);
            }
        }
        return { points, win: Number(simu?.win) || 0 };
    }

    /**
     * Score one team against the snapshot: every opponent counts as often as
     * he can still be fought, opponents fought three times not at all.
     */
    static scoreAgainstOpponents(
        hero: FighterData,
        opponents: SnapshotOpponent[],
        simulate: (hero: FighterData, opponent: FighterData) => { points: number; win: number } = TeamSelectionService.simulateFight,
    ): OpponentScore {
        let points = 0;
        let wins = 0;
        let fights = 0;
        for (const opponent of opponents) {
            const weight = Math.max(0, Math.min(FIGHTS_PER_OPPONENT, opponent.openFights));
            if (weight === 0) continue;
            const result = simulate(hero, opponent.player);
            points += weight * result.points;
            wins += weight * result.win;
            fights += weight;
        }
        return { points, winChance: fights > 0 ? wins / fights : 0, fights };
    }

    /**
     * Hand the thread back to the page for one turn. Through a MessageChannel,
     * not setTimeout(0): browsers stretch zero timers (4 ms when nested, up to
     * a second in a tab that is not in front), and measured live the sliced
     * simulation had covered 37 of 96 teams after 88 seconds that way.
     */
    static yieldToPage(): Promise<void> {
        if (typeof MessageChannel === 'undefined') return new Promise(r => setTimeout(r, 0));
        return new Promise(resolve => {
            const channel = new MessageChannel();
            channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
            channel.port2.postMessage(null);
        });
    }

    /**
     * scoreAgainstOpponents for the page: the same sums, but the thread is
     * handed back every `sliceMs`. Seventy-odd fights in one go froze the
     * tab ("page not responding") on a player's machine.
     */
    static async scoreAgainstOpponentsSliced(
        hero: FighterData,
        opponents: SnapshotOpponent[],
        sliceMs: number = 25,
        simulate: (hero: FighterData, opponent: FighterData) => { points: number; win: number } = TeamSelectionService.simulateFight,
    ): Promise<OpponentScore> {
        let points = 0;
        let wins = 0;
        let fights = 0;
        let sliceStart = nowMs();
        for (const opponent of opponents) {
            const weight = Math.max(0, Math.min(FIGHTS_PER_OPPONENT, opponent.openFights));
            if (weight === 0) continue;
            const result = simulate(hero, opponent.player);
            points += weight * result.points;
            wins += weight * result.win;
            fights += weight;
            if (nowMs() - sliceStart >= sliceMs) {
                await TeamSelectionService.yieldToPage();
                sliceStart = nowMs();
            }
        }
        return { points, winChance: fights > 0 ? wins / fights : 0, fights };
    }

    // ---- Team stat model ---------------------------------------------------

    /**
     * Teams for the calibration of the team model: from girls without gear
     * (Tier 2 and Tier 3 are fine -- Tier 2 sits in the caracs, Tier 3 is
     * divided out), strongest first. The strongest seven and the weakest
     * seven of the pool spread the carac sums; the rest are shuffled with a
     * fixed seed, so the same harem gives the same teams.
     */
    static calibrationTeams(pool: GirlData[], count: number = CALIBRATION_TEAMS): number[][] {
        if (pool.length < 7) return [];
        const sorted = [...pool].sort((a, b) => TeamScoringService.caracsSum(b) - TeamScoringService.caracsSum(a)).slice(0, 120);
        const ids = sorted.map(g => g.id_girl);
        const teams: number[][] = [ids.slice(0, 7), ids.slice(-7)];
        let seed = 12345;
        const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
        for (let tries = 0; teams.length < count && tries < count * 20; tries++) {
            const team = new Set<number>();
            while (team.size < 7) team.add(ids[Math.floor(next() * ids.length)]);
            teams.push([...team]);
        }
        const seen = new Set<string>();
        return teams.filter(t => { const k = TeamSelectionService.teamKey(t); if (seen.has(k)) return false; seen.add(k); return true; });
    }

    /**
     * Least-squares fit of the team model on teams the game calculated;
     * null when the samples cannot carry a slope (fewer than three, or all
     * with the same carac sum).
     */
    static fitTeamModel(samples: CalibrationSample[], harem: Record<ElementType, number>): TeamStatModel | null {
        if (samples.length < 3) return null;
        const fit = (stat: keyof TeamCaracs): [number, number] | null => {
            const el = STAT_SYNERGY[stat];
            const xs = samples.map(s => s.sum);
            const ys = samples.map(s => s.caracs[stat] / (1 + TeamEvaluationService.getSynergy(s.counts, el, harem))
                / (stat === 'damage' ? 1 + s.tier3 : 1));
            const n = xs.length;
            const mx = xs.reduce((a, b) => a + b, 0) / n;
            const my = ys.reduce((a, b) => a + b, 0) / n;
            let sxx = 0;
            let sxy = 0;
            for (let i = 0; i < n; i++) {
                sxx += (xs[i] - mx) * (xs[i] - mx);
                sxy += (xs[i] - mx) * (ys[i] - my);
            }
            if (stat === 'chance') return [my, 0];
            if (sxx <= 1e-9 * n * Math.max(1, mx * mx)) return null;
            const b = sxy / sxx;
            return [my - b * mx, b];
        };
        const ego = fit('ego');
        const damage = fit('damage');
        const defense = fit('defense');
        const chance = fit('chance');
        if (!ego || !damage || !defense || !chance) return null;
        return { ego, damage, defense, chance };
    }

    /** Largest relative miss of the model on the samples it was fitted on. */
    static modelError(model: TeamStatModel, samples: CalibrationSample[], harem: Record<ElementType, number>): number {
        let worst = 0;
        for (const s of samples) {
            const c = TeamSelectionService.modelCaracs(model, s.sum, s.counts, s.tier3, harem);
            for (const stat of ['ego', 'damage', 'defense'] as const) {
                if (s.caracs[stat] > 0) worst = Math.max(worst, Math.abs(c[stat] / s.caracs[stat] - 1));
            }
        }
        return worst;
    }

    /** Team stats for a carac sum, the team's elements and its Tier-3 bonus. */
    static modelCaracs(model: TeamStatModel, sum: number, counts: ElementCounts, tier3: number, harem: Record<ElementType, number>): TeamCaracs {
        const stat = (k: keyof TeamCaracs) =>
            (model[k][0] + model[k][1] * sum) * (1 + TeamEvaluationService.getSynergy(counts, STAT_SYNERGY[k], harem));
        return { ego: stat('ego'), damage: stat('damage') * (1 + tier3), defense: stat('defense'), chance: stat('chance') };
    }

    /** Effective power of a team from its model inputs. */
    static effectiveFromInputs(model: TeamStatModel, inputs: TeamInputs, harem: Record<ElementType, number>): number {
        const caracs = TeamSelectionService.modelCaracs(model, inputs.sum, inputs.counts, inputs.tier3, harem);
        return TeamEvaluationService.computeEffectivePower(caracs, inputs.counts, harem);
    }

    /**
     * `to` measured against `from` (see PowerBreakdown). Answers "why not this
     * girl" and "why not my team": the model input that loses the power is
     * named, rather than only the total.
     */
    static breakdown(model: TeamStatModel, harem: Record<ElementType, number>, from: TeamInputs, to: TeamInputs): PowerBreakdown {
        const eff = (inputs: TeamInputs) => TeamSelectionService.effectiveFromInputs(model, inputs, harem);
        const base = eff(from);
        const rel = (value: number) => base > 0 ? value / base - 1 : 0;
        return {
            total: rel(eff(to)),
            stats: rel(eff({ ...from, sum: to.sum })),
            elements: rel(eff({ ...from, counts: to.counts })),
            tier3: rel(eff({ ...from, tier3: to.tier3 })),
        };
    }

    /**
     * Pairs each girl of `proposal` the `hexagons` do not hold with a hexagon
     * girl she pushes out, so that the gains `gainOf(in, out)` are largest
     * together (every pairing is tried; at most 7! = 5,040). Empty when the
     * two teams differ in size.
     */
    static pairReplacements(proposal: number[], hexagons: number[], gainOf: (inId: number, outId: number) => PowerBreakdown)
        : { inId: number; outId: number; gain: PowerBreakdown }[] {
        const added = proposal.filter(id => !hexagons.includes(id));
        const removed = hexagons.filter(id => !proposal.includes(id));
        if (added.length === 0 || added.length !== removed.length) return [];
        const gains = added.map(a => removed.map(r => gainOf(a, r)));
        let bestOrder: number[] = removed.map((_, i) => i);
        let bestSum = -Infinity;
        const permute = (order: number[], rest: number[]): void => {
            if (rest.length === 0) {
                const sum = order.reduce((acc, ri, ai) => acc + gains[ai][ri].total, 0);
                if (sum > bestSum) { bestSum = sum; bestOrder = order; }
                return;
            }
            for (let k = 0; k < rest.length; k++) permute([...order, rest[k]], [...rest.slice(0, k), ...rest.slice(k + 1)]);
        };
        permute([], removed.map((_, i) => i));
        return added.map((inId, ai) => ({ inId, outId: removed[bestOrder[ai]], gain: gains[ai][bestOrder[ai]] }));
    }

    /** Sum of carac1..3 over the girls. */
    static caracSum(girls: GirlData[]): number {
        return girls.reduce((sum, g) => sum + TeamScoringService.caracsSum(g), 0);
    }
}
