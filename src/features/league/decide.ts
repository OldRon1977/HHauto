// decide.ts -- what a simulated opponent is worth, how the list is ordered, the
// limits of the leagues and the number of fights at once.

import type { BDSMSimu } from "../../mechanics/BDSMSimu";

/** The order of the opponents. Stored is the index of the choice in the menu. */
export const SORT_MODE = { displayed: 0, power: 1, calculated: 2 } as const;

/**
 * Size of the league promotion zone.
 *
 * Kinkoid rule (March 2026): a player is promoted if they finish in the
 * **higher** of the top 15% of the bracket OR the top 20. Hard-coding 20 was
 * only correct for ~100-player brackets (15% of 100 = 15 < 20); larger
 * brackets promote more than 20. A non-finite or non-positive bracket size
 * falls back to the floor of 20.
 *
 * @param bracketSize number of players in the league bracket
 * @returns how many top ranks get promoted (always >= 20)
 */
export function leaguePromotionCutoff(bracketSize: number): number {
    if (!Number.isFinite(bracketSize) || bracketSize <= 0) return 20;
    return Math.max(Math.round(0.15 * bracketSize), 20);
}

/**
 * The place whose points the player must not reach, to go down: the first of
 * the places that do, or the one above it for a player who is among them.
 */
export function chooseDemotionRank(rank: number, rowCount: number, isNarrowScreen: boolean): number {
    const total = rowCount + 1 + (isNarrowScreen ? 1 : 0);
    return rank > total - 15 ? total - 15 : total - 14;
}

/** The place whose points the player must not reach, to stay in the league. */
export function chooseStayRank(rank: number, bracketSize: number): number {
    const cutoff = leaguePromotionCutoff(bracketSize);
    return rank > cutoff ? cutoff : cutoff + 1;
}

export interface FightCount {
    /** The open fights against the opponent. */
    available: number;
    energy: number;
    /** The energy to keep. */
    threshold: number;
    score: number;
    maxPointsPerFight: number;
    /** The score not to reach, 0 or less without a limit. */
    maxStay: number;
}

/** All open fights at once, or one when the energy or the limit does not allow that. */
export function countFights(state: FightCount): number {
    const { available, maxStay } = state;
    if (available <= 1 || state.energy < available + state.threshold) return 1;
    if (maxStay > 0 && state.score + available * state.maxPointsPerFight >= maxStay) return 1;
    return available;
}

/** One simulated opponent. The field names are those in the storage. */
export interface LeagueOpponent {
    opponent_id: number | string;
    nickname: string;
    power: number;
    simuPoints: number;
    simu: BDSMSimu;
}

export interface OpponentList {
    expirationDate: number;
    opponentsList: LeagueOpponent[];
}

/** The league points to expect from one fight, 0 without a point distribution. */
export function calculateExpectedPoints(simu: BDSMSimu): number {
    const points = simu.points;
    let expectedValue = 0;
    if (points) {
        for (let i = 25; i >= 3; i--) {
            if (points[i]) {
                expectedValue += i * points[i];
            }
        }
    }
    return expectedValue;
}

/**
 * A new list: most points first, by power, or as the page has them.
 *
 * By power: the script HH++ BDSM puts its points, 25 at most, in the column of
 * the power. Next to 26 first is then most points first, and without it, with
 * powers of four digits and more, weakest first.
 */
export function orderOpponents(opponents: LeagueOpponent[], by: "points" | "power" | "page"): LeagueOpponent[] {
    const ordered = [...opponents];
    if (by === "points") ordered.sort((a, b) => b.simuPoints - a.simuPoints);
    if (by === "power") ordered.sort((a, b) => Math.abs(26 - a.power) - Math.abs(26 - b.power));
    return ordered;
}

export interface Score {
    chance: number;
    points: number;
}

/** Best first: by the chance to win, then by the points. */
export function compareScores(a: Score, b: Score): number {
    return b.chance === a.chance ? b.points - a.points : b.chance - a.chance;
}
