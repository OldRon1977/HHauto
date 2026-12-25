// decide.ts -- whether to fight now.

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

/**
 * A daily goal is fought for without a booster as well. Worship that would
 * overflow during the rest is spent whatever the timer, the thresholds and the
 * booster say.
 */
export function isTimeToFight(conditions: FightConditions): boolean {
    const { worship, threshold, runThreshold } = conditions;
    if (worship > 0 && conditions.plannedSpending > 0) return true;

    // A run begins at the run threshold itself, but goes on only above the
    // threshold: that much worship is kept.
    const isWorshipEnough = worship > threshold && (conditions.isRunOngoing || worship >= runThreshold);
    return conditions.isTimerExpired
        && isWorshipEnough
        && (!conditions.isBoosterMissing || conditions.hasDailyGoal);
}
