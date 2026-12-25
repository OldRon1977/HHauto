// decide.ts -- what a simulated opponent is worth and how the list is ordered.

import type { BDSMSimu } from "../../mechanics/BDSMSimu";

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

export interface Score {
    chance: number;
    points: number;
}

/** Best first: by the chance to win, then by the points. */
export function compareScores(a: Score, b: Score): number {
    return b.chance === a.chance ? b.points - a.points : b.chance - a.chance;
}
