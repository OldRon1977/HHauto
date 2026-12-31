// read.ts -- how long until the next look, as the open shop popup says it.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readVisibleBundleTimerTexts } from "../../game/paymentPopup";
import { convertTimeToInt } from "../../game/timerText";
import { classifyExpiryTime, decideExpiryTime, extractTimerText, minScrapedSeconds } from "./decide";

export function readExpirySeconds(): number {
    let scrapedSeconds: number | null = null;
    const timerTexts = readVisibleBundleTimerTexts();
    if (timerTexts.length > 0) {
        // The visible tab can show several bundle tiles at once (each with its
        // own countdown), so reduce every scraped value to the soonest one.
        const scrapedValues = timerTexts.map((text) => Number(convertTimeToInt(extractTimerText(text))));
        scrapedSeconds = minScrapedSeconds(scrapedValues);
        logHHAuto('freeBundleTimer', scrapedSeconds);
    }
    const fallbackSeconds = ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
    const decision = decideExpiryTime({ scrapedSeconds, fallbackSeconds });
    switch (classifyExpiryTime(scrapedSeconds)) {
        case 'missing':
            logHHAuto('ERROR: can\'t get bundle expiry time, default to maxCollectionDelay');
            break;
        case 'capped':
            // Not an error: a real bundle timer was read, it's just a
            // long-running one (>= 24h). Cap to maxCollectionDelay so the next
            // check doesn't wait out the full duration.
            logHHAuto('Bundle timer ' + scrapedSeconds + 's is >= 24h, capping to maxCollectionDelay.');
            break;
    }
    return decision;
}
