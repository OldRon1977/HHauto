// energyFight.ts -- whether a fighting feature that spends an energy fights now.

export interface EnergyFightConditions {
    energy: number;
    /** The energy to keep. */
    threshold: number;
    /** The energy at which a run begins, 0 for no runs. */
    runThreshold: number;
    isRunOngoing: boolean;
    isTimerExpired: boolean;
    /** Energy still to be spent before the script rests. */
    plannedSpending: number;
    /** The player only wants boosted fights and no booster runs. */
    isBoosterMissing: boolean;
}

/**
 * Energy that would overflow during the rest is spent whatever the timer, the
 * thresholds and the booster say.
 */
export function isFightDue(conditions: EnergyFightConditions): boolean {
    const { energy, threshold, runThreshold } = conditions;
    if (energy > 0 && conditions.plannedSpending > 0) return true;

    // A run begins at the run threshold itself, but goes on only above the
    // threshold: that much energy is kept.
    const isEnergyEnough = energy > threshold && (conditions.isRunOngoing || energy >= runThreshold);
    return conditions.isTimerExpired && isEnergyEnough && !conditions.isBoosterMissing;
}
