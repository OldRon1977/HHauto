// read.ts -- the open Double Penetration tab: its end and its entry in the
// event list.

import { randomInterval } from "../../core/random";
import { setTimer } from "../../core/timers/timers";
import { readEventEndText } from "../../game/eventPage";
import { convertTimeToInt } from "../../game/timerText";
import { createEventEntry, EventEntry, EventRef } from "../../mechanics/eventRegistry";

/** Seconds until the event ends; an hour on a tab without a countdown, on purpose. */
export function readSecondsToEnd(): number {
    const endText = readEventEndText();
    return endText ? convertTimeToInt(endText) : 3600;
}

/** Sets the timer to the end of the event and returns its entry. */
export function readEventEntry(event: EventRef): EventEntry {
    const secondsToRefresh = randomInterval(3600, 4000);
    const secondsToEnd = readSecondsToEnd();
    setTimer('eventDPGoing', secondsToEnd);
    return createEventEntry(event, secondsToEnd, secondsToRefresh, false);
}
