// rubricTeams.ts -- the teams a rubric scores.
//
// The builder's picks, one round of single swaps around the stat-sum pick, and
// the strongest team of every element mix (teamSwaps.ts), each with the
// builder's leader -- the Mythic with the Tier-5 Shield -- in position 1. The
// swap search then goes on from the strongest candidate and from the hexagons
// until no single swap helps; in position 1 it tries only girls of the leader's
// rarity and Tier-5 skill, so the leader rule still holds.

import { logHHAuto } from "../../core/log/log";
import { filterEligible, leaderPriority } from "./girlRating";
import { buildTeamCandidates } from "./teamCandidates";
import type { GirlData } from "./teamGirl";
import { teamKey } from "./teamModel";
import { buildElementMixes, buildSwapNeighbours, improveBySwaps } from "./teamSwaps";

/** Without the teams that hold the same girls as an earlier one. */
export function dropRepeatedTeams(teams: number[][]): number[][] {
    const seen = new Set<string>();
    return teams.filter((team) => {
        const key = teamKey(team);
        if (team.length === 0 || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

export function buildRubricTeams(girls: GirlData[]): number[][] {
    const built = buildTeamCandidates(girls).map((team) => team.map((girl) => girl.id_girl));
    if (built.length === 0) return [];
    const [pick] = built;
    const pool = filterEligible(girls);
    return dropRepeatedTeams([...built, ...buildSwapNeighbours(pick, pool), ...buildElementMixes(pick[0], pool)]);
}

/** The girls allowed on position 1: the leader's rarity and Tier-5 skill. */
export function findLeaders(leader: GirlData, eligible: GirlData[]): number[] {
    const tier5 = leaderPriority(leader.element);
    return eligible
        .filter((girl) => girl.rarity === leader.rarity && leaderPriority(girl.element) === tier5)
        .map((girl) => girl.id_girl);
}

/**
 * The teams the swap search ends on. It runs on the effective power in every
 * rubric: the fight simulation is too slow for thousands of swaps.
 */
export async function searchBySwaps(
    rubricId: string, teams: number[][], hexagons: number[], girls: GirlData[], powerOf: (ids: number[]) => number,
): Promise<number[][]> {
    const pool = filterEligible(girls);
    const ids = pool.map((girl) => girl.id_girl);
    const starts = [{ name: "the strongest candidate", team: findStrongest(teams, powerOf) }];
    if (hexagons.length === 7 && hexagons.every((id) => ids.includes(id))) {
        starts.push({ name: "the hexagons", team: hexagons });
    }
    const found: number[][] = [];
    for (const { name, team } of starts) {
        const leader = pool.find((girl) => girl.id_girl === team[0]);
        if (!leader) continue;
        const end = await improveBySwaps(team, ids, findLeaders(leader, pool), powerOf);
        logHHAuto(`Team selection ${rubricId}: swap search from ${name}, `
            + `${end.rounds} rounds, ${end.ids.join(",")} effective ${end.score}`);
        found.push(end.ids);
    }
    return found;
}

function findStrongest(teams: number[][], powerOf: (ids: number[]) => number): number[] {
    let strongest: number[] = [];
    let highest = -Infinity;
    for (const team of teams) {
        const power = powerOf(team);
        if (power > highest) {
            highest = power;
            strongest = team;
        }
    }
    return strongest;
}
