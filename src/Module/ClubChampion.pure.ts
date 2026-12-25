// ClubChampion.pure.ts -- Pure decision logic for the club-champion auto module.
//
// decideNextClubChampionTime maps the scraped "seconds to next timer" plus the
// autoClubForceStart setting onto the [min, max] window the impure adapter
// then feeds into randomInterval. The girl-reward substitution is deliberately
// NOT modelled here -- it happens at the DOM-scrape boundary
// (getNextClubChampionTimer) and feeds a pre-substituted secsToNextTimer into
// this function. That keeps the pure layer uniform: input is one number,
// output is one window.
//
// Aligning the timer with that of the champions is in
// mechanics/championTimers.ts.

export type NextClubChampionTimerState = {
    /**
     * Seconds left on whichever rest timer the DOM scraped, AFTER the
     * girl-reward substitution. -1 means no timer was found.
     */
    secsToNextTimer: number;
    /**
     * Setting_autoClubForceStart. When true and the timer exceeds 7200s,
     * the window narrows to [115min, 125min] so the bot still runs in a
     * sensible cadence instead of waiting two hours.
     */
    autoClubForceStart: boolean;
};

type NextClubChampionTimerReason =
    | 'no-timer'
    | 'force-start'
    | 'normal';

export type NextClubChampionTimerDecision = {
    minTime: number;
    maxTime: number;
    reason: NextClubChampionTimerReason;
};

/**
 * Map the scraped timer plus force-start flag to a [min, max] window for
 * randomInterval -- the three-branch cascade of updateClubChampionTimer:
 *
 *   secsToNextTimer === -1                     -> [15*60, 17*60]   no-timer
 *   secsToNextTimer >  7200 && force-start     -> [115*60, 125*60] force-start
 *   else                                       -> [secs, secs+180] normal
 *
 * The 7200s threshold is strict (>): a timer of exactly 7200 falls
 * through to the normal branch.
 */
export function decideNextClubChampionTime(
    state: NextClubChampionTimerState,
): NextClubChampionTimerDecision {
    if (state.secsToNextTimer === -1) {
        return { minTime: 15 * 60, maxTime: 17 * 60, reason: 'no-timer' };
    }
    if (state.secsToNextTimer > 7200 && state.autoClubForceStart) {
        return { minTime: 115 * 60, maxTime: 125 * 60, reason: 'force-start' };
    }
    return {
        minTime: state.secsToNextTimer,
        maxTime: 180 + state.secsToNextTimer,
        reason: 'normal',
    };
}
