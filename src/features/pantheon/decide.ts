// decide.ts -- whether to fight now.

import { isFightDue } from "../../mechanics/energyFight";

export interface FightConditions {
    worship: number;
    /** The worship to keep. */
    threshold: number;
    /** The worship at which a run begins, 0 for no runs. */
    runThreshold: number;
    isRunOngoing: boolean;
    isTimerExpired: boolean;
    /** Worship still to be spent before the script rests. */
    plannedSpending: number;
    /** The player only wants boosted fights and no booster runs. */
    isBoosterMissing: boolean;
    hasDailyGoal: boolean;
}

/** A daily goal is fought for without a booster as well. */
export function isTimeToFight(conditions: FightConditions): boolean {
    return isFightDue({
        ...conditions,
        energy: conditions.worship,
        isBoosterMissing: conditions.isBoosterMissing && !conditions.hasDailyGoal,
    });
}
