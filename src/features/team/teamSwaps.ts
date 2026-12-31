// teamSwaps.ts -- The candidates around a pick and the swap search: element
// mixes, single swaps, and the pairing of new girls with the ones they push
// out.
//
// Why a wider candidate set: the builder ranks girls by caracs_sum, which
// weighs carac1, carac2 and carac3 alike, and so does the game's team
// calculation (teamModel.ts). What caracs_sum misses is the element synergy and
// the Tier-3 trait bonus; one round of single swaps around the stat-sum pick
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
// Depends on: core/clock.ts, core/yieldToPage.ts, features/team/girlRating.ts,
//   features/team/teamModel.ts (PowerBreakdown)
// Used by: rubricTeams.ts, calculateRubric.ts

import { nowMs } from '../../core/clock';
import { yieldToPage } from '../../core/yieldToPage';
import { SAME_SCORE, sumCaracs } from './girlRating';
import type { PowerBreakdown } from './teamModel';
import type { GirlData } from './teamGirl';
import type { ElementType } from '../../game/types/FighterTypes';

/** Girls per team. */
const TEAM_SIZE = 7;

/** Swap partners tried per position around the stat-sum pick. */
const SWAP_ALTERNATIVES = 15;

/**
 * The leader plus, for every split of positions 2-7 over the elements,
 * the strongest girls of each element by caracs_sum. A split asking more
 * girls of an element than the pool holds is left out. Within the team
 * the girls stand strongest first.
 */
export function buildElementMixes(leaderId: number, pool: GirlData[]): number[][] {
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
        list.sort((a, b) => sumCaracs(b) - sumCaracs(a));
    }
    const out: number[][] = [];
    const counts: number[] = new Array(elements.length).fill(0);
    const walk = (index: number, left: number): void => {
        if (index === elements.length - 1) {
            if (left > byElement.get(elements[index])!.length) return;
            counts[index] = left;
            const girls = elements.flatMap((e, i) => byElement.get(e)!.slice(0, counts[i]))
                .sort((a, b) => sumCaracs(b) - sumCaracs(a));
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
export async function improveBySwaps(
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
                    await yieldToPage();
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
export function buildSwapNeighbours(base: number[], pool: GirlData[], alternatives: number = SWAP_ALTERNATIVES): number[][] {
    const inTeam = new Set(base);
    const partners = pool
        .filter(g => !inTeam.has(g.id_girl))
        .sort((a, b) => sumCaracs(b) - sumCaracs(a))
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
 * Pairs each girl of `proposal` the `hexagons` do not hold with a hexagon
 * girl she pushes out, so that the gains `gainOf(in, out)` are largest
 * together (every pairing is tried; at most 7! = 5,040). Empty when the
 * two teams differ in size.
 */
export function pairReplacements(proposal: number[], hexagons: number[], gainOf: (inId: number, outId: number) => PowerBreakdown)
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
