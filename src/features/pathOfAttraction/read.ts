// read.ts -- the open Path of Attraction tab: its end, its claimable rewards
// and its entry in the event list.

import { logHHAuto } from "../../core/log/log";
import { nowMs } from "../../core/clock";
import { debugDate } from "../../core/timers/duration";
import { getSecondsLeft, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    findClaimableSlots, PATH_OF_ATTRACTION_PASS, PathOfAttractionSlot, readEndText, readNumberOfClaimed,
    readNumberOfTiers,
} from "../../game/pathOfAttractionPage";
import { convertTimeToInt } from "../../game/timerText";
import { getLimitTimeBeforeEnd } from "../../mechanics/collectAllWindow";
import { createEventEntry, EventEntry, EventRef } from "../../mechanics/eventRegistry";
import { ownsPass } from "../../mechanics/rewardTrack";
import { chooseBooking } from "./decide";
import { pathOfAttractionCollectAllEnabled, pathOfAttractionEndDate } from "./state";

const TIMER = "PoARemainingTime";

/**
 * Seconds until the event ends, 0 when unknown or over. A running timer is
 * kept; the countdown of the page sets it otherwise.
 */
export function readSecondsToEnd(): number {
    const endText = readEndText();
    if (endText !== null && (getSecondsLeft(TIMER) === 0 || pathOfAttractionEndDate.read() === undefined)) {
        const seconds = Number(convertTimeToInt(endText));
        setTimer(TIMER, seconds);
        pathOfAttractionEndDate.write(Math.ceil(nowMs() / 1000) + seconds);
    } else if (endText === null && getSecondsLeft(TIMER) === 0) {
        // Without this line the miss leaves no trace, and every reader sees
        // the same 0 as for an event that is over (#1846).
        logHHAuto("PoA: no expiry timer on the page, remaining time stays unknown.");
    }
    return getSecondsLeft(TIMER);
}

/** The claimable rewards of the two halves; none of the pass half without the pass. */
export function readClaimableRewards(): { free: PathOfAttractionSlot[]; paid: PathOfAttractionSlot[] } {
    const free = findClaimableSlots("free");
    const paid = ownsPass(PATH_OF_ATTRACTION_PASS) ? findClaimableSlots("paid") : [];
    return { free, paid };
}

/** Whether every tier is claimed, of the pass half only with the pass. */
export function isCompleted(): boolean {
    const numberTiers = readNumberOfTiers();
    const numberClaimedFree = readNumberOfClaimed("free");
    const numberClaimedPaid = readNumberOfClaimed("paid");
    if (!ownsPass(PATH_OF_ATTRACTION_PASS)) {
        return numberClaimedFree >= numberTiers;
    }
    return numberClaimedFree >= numberTiers && numberClaimedPaid >= numberTiers;
}

/** Sets the timer to the end of the event and returns its entry. */
export function readEventEntry(event: EventRef): EventEntry {
    const secondsToEnd = readSecondsToEnd();
    logHHAuto("PoA end in " + debugDate(secondsToEnd));

    const booking = chooseBooking(secondsToEnd, {
        usualDelay: ConfigHelper.getHHScriptVars('maxCollectionDelay'),
        limitBeforeEnd: getLimitTimeBeforeEnd(),
        isCollectAllEnabled: pathOfAttractionCollectAllEnabled.read(),
    });
    if (!(secondsToEnd > 0)) {
        logHHAuto("PoA end unknown, booking " + debugDate(booking.secondsToEnd) + " until the timer can be read.");
    }
    logHHAuto("PoA next refres in " + debugDate(booking.secondsToRefresh));

    return createEventEntry(event, booking.secondsToEnd, booking.secondsToRefresh, isCompleted());
}
