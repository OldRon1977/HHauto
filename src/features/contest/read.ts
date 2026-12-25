// read.ts -- the times the contests page shows.

import { findContestClaimButtons, readContestRemainingText, readNextContestText } from "../../game/contestPage";
import { readContestsTimer } from "../../game/pageData";
import { convertTimeToInt } from "../../game/timerText";
import type { ContestTimes } from "./decide";

/**
 * Undefined when the page has no contest data. The page's countdowns win over
 * that data: it is from when the page was loaded.
 */
export function readContestTimes(): ContestTimes | undefined {
    const atPageLoad = readContestsTimer();
    if (!atPageLoad) return undefined;

    const nextContestText = readNextContestText();
    const remainingText = readContestRemainingText();
    return {
        nextContestSeconds: nextContestText === undefined ? atPageLoad.next_contest : convertTimeToInt(nextContestText),
        remainingSeconds: remainingText === undefined ? atPageLoad.remaining_time : convertTimeToInt(remainingText),
        durationSeconds: atPageLoad.duration,
        hasClaimableReward: findContestClaimButtons().length > 0,
    };
}
