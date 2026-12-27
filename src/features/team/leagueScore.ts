// leagueScore.ts -- The score of a team against the open league opponents.
//
// Why the opponents are weighed by open fights: a league opponent can be
// fought exactly three times. One who has been fought three times no longer
// matters for the team, one with a single fight left matters a third.
//
// Depends on: mechanics/battleSimulation.ts (league fight simulation),
//   mechanics/leagueOpponents.ts (the open opponents),
//   features/team/effectivePower.ts (synergies), game/teamCaracs.ts (TeamCaracs),
//   core/clock.ts, core/yieldToPage.ts
// Used by: Module/TeamSelectionPopup.ts

import { nowMs } from '../../core/clock';
import { yieldToPage } from '../../core/yieldToPage';
import { calculateBattleProbabilities, createBattlePlayers } from '../../mechanics/battleSimulation';
import { FighterData, FIGHTS_PER_OPPONENT, SkillTiers, SnapshotOpponent } from '../../mechanics/leagueOpponents';
import { countTeamElements, getSynergy } from './effectivePower';
import type { TeamCaracs } from '../../game/teamCaracs';
import type { GirlData } from './teamGirl';
import type { ElementType } from '../../game/types/FighterTypes';

const ELEMENTS: ElementType[] = ['fire', 'water', 'nature', 'stone', 'sun', 'darkness', 'light', 'psychic'];

export interface OpponentScore {
    /** Expected league points over all open fights. */
    points: number;
    /** Win chance averaged over the open fights. */
    winChance: number;
    /** Open fights the score covers. */
    fights: number;
}

/**
 * The shape createBattlePlayers reads for our side, built from
 * the stats the game calculated for the team: team and harem synergy per
 * element, the theme from three girls of one element on, and the girls'
 * skill tiers for the Tier-4/Tier-5 estimate (leader first).
 */
export function buildHeroFighter(caracs: TeamCaracs, girls: GirlData[], harem: Record<ElementType, number>): FighterData {
    const counts = countTeamElements(girls);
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
                bonus_multiplier: getSynergy(counts, e, harem),
            })),
            girls: girls.map(g => ({
                skill_tiers_info: (g.skill_tiers_info || {}) as SkillTiers,
                girl: { element_data: { type: g.element } },
            })),
        },
    };
}

/** Expected league points and win chance of one simulated fight. */
function simulateFight(hero: FighterData, opponent: FighterData): { points: number; win: number } {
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
 *
 * The thread is handed back every `sliceMs`. Seventy-odd fights in one go
 * froze the tab ("page not responding") on a player's machine.
 */
export async function scoreAgainstOpponents(
    hero: FighterData,
    opponents: SnapshotOpponent[],
    sliceMs: number = 25,
): Promise<OpponentScore> {
    let points = 0;
    let wins = 0;
    let fights = 0;
    let sliceStart = nowMs();
    for (const opponent of opponents) {
        const weight = Math.max(0, Math.min(FIGHTS_PER_OPPONENT, opponent.openFights));
        if (weight === 0) continue;
        const result = simulateFight(hero, opponent.player);
        points += weight * result.points;
        wins += weight * result.win;
        fights += weight;
        if (nowMs() - sliceStart >= sliceMs) {
            await yieldToPage();
            sliceStart = nowMs();
        }
    }
    return { points, winChance: fights > 0 ? wins / fights : 0, fights };
}
