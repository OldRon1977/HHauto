// read.ts -- what the game says about the seasonal event.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readSeasonalEvent } from "../../game/pageData";
import { RANK_TAB_CONTAINERS, readRankTimerTexts, SEASONAL_PASS } from "../../game/seasonalPage";
import { convertTimeToInt } from "../../game/timerText";
import { ownsPass } from "../../mechanics/rewardTrack";

export function isEventActive(): boolean {
    const event = readSeasonalEvent();
    return event.isEventActive || event.eventSecondsLeft! > 0 || event.isMegaEventActive || event.megaEventSecondsLeft! > 0;
}

export function isPassOwned(): boolean {
    return ownsPass(SEASONAL_PASS);
}

/**
 * Seconds until the next rank reset, read after both rank tabs were
 * clicked and answered. Each tab draws its timer into its own container:
 * a seasonal event that is not a mega event has only the event ranking
 * (measured: no #top_ranking_tab, #top_ranking_tab_container hidden and
 * empty, the timer in #event_ranking_tab_container). With both timers on
 * the page the earlier reset wins, so no rank reward waits for the later
 * one; whether the two resets ever differ is not measured.
 */
export function readSecondsToRankReset(): number {
    const timers = readRankTimerTexts()
        .map(text => Number(convertTimeToInt(text)))
        .filter(t => Number.isFinite(t) && t > 0);

    if (timers.length > 0) return Math.min(...timers);
    logHHAuto('ERROR: can\'t get seasonal rank timer in ' + RANK_TAB_CONTAINERS.join(' or ')
        + ', default to maxCollectionDelay');
    return ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
}
