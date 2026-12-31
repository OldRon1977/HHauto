// read.ts -- the entry of Sultry Mysteries in the event list.

import { randomInterval } from "../../core/random";
import { setTimer } from "../../core/timers/timers";
import { readEventEndText } from "../../game/eventPage";
import { readSecondsToEndValue } from "../../game/sultryMysteriesPage";
import { convertTimeToInt } from "../../game/timerText";
import { createEventEntry, EventEntry, EventRef } from "../../mechanics/eventRegistry";
import { chooseSecondsToEnd } from "./decide";

/** Sets the timer to the end of the event and returns its entry. */
export function readEventEntry(event: EventRef): EventEntry {
    const endText = readEventEndText();
    const domSecondsLeft = endText ? convertTimeToInt(endText) : null;
    const secondsLeft = chooseSecondsToEnd(readSecondsToEndValue(), domSecondsLeft, 3600);
    setTimer('eventSultryMysteryGoing', secondsLeft);
    return createEventEntry(event, secondsLeft, randomInterval(3600, 4000), false);
}
