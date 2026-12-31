// contestWait.ts
//
// "Wait for contest": near the end of a contest the script stops spending
// energy and collecting until the next contest runs, so that the points count
// there. Many features ask for it, so it stands here and not in the contest
// feature, which only sets the two timers it reads.
//
// Declares the two settings behind it. app/stateSetup.ts loads this file,
// so that they are registered whoever else imports it.
import { defineState } from "../core/state/defineState";
import { booleanType, numberType } from "../core/state/stateTypes";
import { clearTimer, getSecondsLeft } from "../core/timers/timers";

export const contestWaitEnabled = defineState({
    key: "Setting_waitforContest",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {
        onNewValue: () => {
            clearTimer('contestRemainingTime');
            clearTimer('nextContestTime');
        },
    },
});

const contestSafeSeconds = defineState({
    key: "Setting_safeSecondsForContest",
    kind: "setting",
    // An emptied input field means no safety time, not the default.
    type: { ...numberType, parse: (text) => Number(text) >= 0 ? Number(text) : undefined },
    default: 120,
    menu: { pattern: "[0-9]+" },
});

/** Seconds before the end of a contest in which nothing is spent any more; 0 when not waiting. */
export function getContestSafeTime(): number {
    return contestWaitEnabled.read() ? contestSafeSeconds.read() : 0;
}

/** False while the script waits for the next contest. */
export function canCollectCompetitionActive(): boolean {
    return !contestWaitEnabled.read()
        || !((getSecondsLeft('contestRemainingTime') - getContestSafeTime()) < 0 && getSecondsLeft('nextContestTime') > 0);
}
