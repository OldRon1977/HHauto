// act.ts -- asks the game for the blessings of the week.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { requestGirlBlessings } from "../../game/girlBlessings";
import type { BlessingsResponse } from "../../game/girlBlessings";
import { parseBlessedElement, parseBlessedTraits, parseBlessedValues } from "./blessingText";
import { blessingsCache } from "./state";
import type { BlessingData } from "./state";

const CACHE_DURATION_MS = 12 * 60 * 60 * 1000; // 12 hours

function keepAnswer(response: BlessingsResponse): void {
    if (!response || !response.success) {
        logHHAuto('Blessings: fetch failed: ' + JSON.stringify(response));
        return;
    }

    logHHAuto('Blessings: response keys: ' + Object.keys(response).join(', '));
    logHHAuto('Blessings: raw (500 chars): ' + JSON.stringify(response).substring(0, 500));

    const blessingData: BlessingData = {
        timestamp: nowMs(),
        raw: response,
        blessedTraits: parseBlessedTraits(response),
        blessedValues: parseBlessedValues(response),
        blessedElement: parseBlessedElement(response),
    };

    blessingsCache.write(blessingData);
    logHHAuto('Blessings: cached. Traits: ' + blessingData.blessedTraits.join(', ') + ', Element: ' + (blessingData.blessedElement || 'unknown'));
}

/** Asks again when the kept answer is 12 hours old or there is none. */
export function refreshBlessings(): void {
    const cached = blessingsCache.read();
    if (cached && (nowMs() - cached.timestamp) < CACHE_DURATION_MS) {
        return;
    }
    if (requestGirlBlessings(keepAnswer)) {
        logHHAuto('Blessings: fetching blessings...');
    } else {
        logHHAuto('Blessings: hh_ajax not available');
    }
}
