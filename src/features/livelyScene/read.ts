// read.ts -- the open Lively Scene tab: its end and its entry in the event
// list.

import { randomInterval } from "../../core/random";
import { setTimer } from "../../core/timers/timers";
import { readEventEndText } from "../../game/eventPage";
import { isEveryPieceTaken } from "../../game/livelyScenePage";
import { convertTimeToInt } from "../../game/timerText";
import { createEventEntry, EventEntry, EventRef } from "../../mechanics/eventRegistry";

/**
 * Seconds until the event ends; 3600 on a tab without a countdown.
 *
 * That opens the final window of "collect all" for every setting above one
 * hour. Kept, because no measurement says the countdown can be missing here.
 */
export function readSecondsToEnd(): number {
    const endText = readEventEndText();
    return endText ? convertTimeToInt(endText) : 3600;
}

/** Sets the timer to the end of the event and returns its entry. */
export function readEventEntry(event: EventRef): EventEntry {
    const secondsToEnd = readSecondsToEnd();
    // An event that ends before its own next_refresh is never looked at again:
    // pruneExpiredEvents drops the entry as expired first. The next visit stays
    // inside the event, so rewards that unlock in the last hour are still
    // reached (#1857).
    const secondsToRefresh = Math.min(randomInterval(3600, 4000), Math.max(Math.floor(secondsToEnd / 2), 60));
    setTimer('eventLivelySceneGoing', secondsToEnd);
    return createEventEntry(event, secondsToEnd, secondsToRefresh, isEveryPieceTaken());
}
