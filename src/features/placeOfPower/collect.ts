// collect.ts -- the list of places: notes a locked place, claims the rewards,
// builds the list of places to start and sets the timers.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { resumeAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { clearTimer, setTimer } from "../../core/timers/timers";
import {
    acquirePostMutex,
    AJAX_IDLE_SETTLE_MS,
    AJAX_IDLE_TIMEOUT_MS,
    awaitServerSettleAfterPost,
    releasePostMutex,
    waitForAjaxIdle,
} from "../../game/ajaxTracker";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage, getPopFallbackIndex } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { findClaimButtons, readPlaceIds, readPlacesWithStatus, readRunningPlaces } from "../../game/placeOfPowerPage";
import { convertTimeToInt } from "../../game/timerText";
import { closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import {
    allPlacesEnabled,
    availablePlaces,
    invertedOrderEnabled,
    placeCount,
    placeFilter,
    placesToStart,
    placesUnableToStart,
    rememberUnableToStart,
    removeFromStartList,
    targetedPlace,
    waitForLastEnabled,
} from "./state";

/**
 * The URL targets a place (?tab=pop&pop_id=N), but the game has sent the
 * player back to the list: the place is locked.
 */
function noteLockedPlace(): void {
    const lockedPopIndex = getPopFallbackIndex();
    if (lockedPopIndex === null) return;
    rememberUnableToStart(lockedPopIndex, `Unable to go to Pop ${lockedPopIndex} as it is locked.`);
    removeFromStartList(lockedPopIndex);
}

/** Stores which places the page has; returns their ids in the order to start them, joined by ";". */
function readPageOrder(): string {
    const ids = readPlaceIds();
    placeCount.write(ids.length);
    logHHAuto("totalpops : " + placeCount.read());
    if (invertedOrderEnabled.read()) ids.reverse();
    const order = ids.join(";");
    if (allPlacesEnabled.read()) {
        placeFilter.write(order.split(";"));
    }
    availablePlaces.write(order.split(";"));
    return order;
}

/** Waits for the ajax channel; on a timeout gives the mutex back and the loop goes on. */
async function isIdleAfterClaim(stillBusyMessage: string): Promise<boolean> {
    if (await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS)) return true;
    logHHAuto(stillBusyMessage);
    releasePostMutex();
    autoLoopEnabled.write(true);
    return false;
}

/** Claims the first reward of the list and loads the list again. */
async function claimFirstReward(buttons: JQuery<HTMLElement>): Promise<void> {
    // One claim POST at a time (#1598, ADR-003-ajax-post-mutex.md): another
    // POST on top of it, while the server still works on it, produces HTTP
    // Forbidden on accounts with very large rosters.
    if (!acquirePostMutex('pop:claim')) {
        logHHAuto('PoP: another POST in flight, deferring claim');
        autoLoopEnabled.write(true);
        return;
    }
    const claimedPopId = buttons.first().parent().attr('pop_id');
    const claimStart = nowMs();
    buttons.first().trigger('click');
    logHHAuto("Claimed reward for PoP : " + claimedPopId);
    // Changing the page before the claim POST is answered cancels it
    // (NS_BINDING_ABORTED) and the server answers the next call with Forbidden
    // (#1598; the answer can take 10-12 s in Firefox Private Browsing). So a
    // timeout leaves the page as it is, and a later tick tries again.
    if (!await isIdleAfterClaim('PoP: claim AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, deferring popup/navigation')) return;
    const claimDuration = nowMs() - claimStart;
    closeRewardPopupIfAny(); // Will refresh the page
    // Wait again in case closing the popup itself fires a request.
    if (!await isIdleAfterClaim('PoP: popup-close AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, deferring navigation')) return;
    // Released before the settle pause, which is the actual race protection:
    // the server still needs time to commit the claim after its answer, and an
    // earlier request produces Forbidden (2400-girls account: claim 6.7 s,
    // safe gap about 27 s).
    releasePostMutex();
    await awaitServerSettleAfterPost(claimDuration);
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDPowerplacemain"), {}, randomInterval(1500, 2500));
}

/** Sets when to look at the places again, from the running ones. */
function setTimersFromRunningPlaces(filtered: string[], unable: string[]): void {
    let minTime = -1;
    let maxTime = -1;
    clearTimer('minPowerPlacesTime');
    clearTimer('maxPowerPlacesTime');
    for (const { id, remainingText } of readRunningPlaces()) {
        if (id === undefined || !filtered.includes(id) || unable.includes(id)) continue;
        const time = convertTimeToInt(remainingText);
        if (minTime === -1 || time === -1 || minTime > time) minTime = time;
        if (maxTime === -1 || maxTime < time) maxTime = time;
    }

    if (minTime === -1) {
        setTimer('minPowerPlacesTime', randomInterval(60, 100));
    } else if (minTime > 7 * 60 * 60) {
        // The next place ends in more than 7 hours: look again in 20-25 minutes
        // instead. (Open: whether 20 minutes rather than a longer wait is
        // intended.)
        setTimer('minPowerPlacesTime', randomInterval(20 * 60, 25 * 60));
    } else if (waitForLastEnabled.read() && maxTime !== -1) {
        setTimer('minPowerPlacesTime', Number(maxTime) + randomInterval(2 * 60, 5 * 60));
    } else {
        setTimer('minPowerPlacesTime', Number(minTime) + randomInterval(1 * 60, 3 * 60));
    }
    if (maxTime !== -1) {
        setTimer('maxPowerPlacesTime', Number(maxTime) + randomInterval(1, 10));
    }
}

/** Notes the places to start, those with a reward first, and sets the timers. */
function buildStartList(order: string): void {
    const filtered = placeFilter.read();
    const unable = placesUnableToStart.read() ?? [];
    const isWanted = (id: string) => filtered.includes(id) && !unable.includes(id) && order.includes(id);

    const toStart = readPlacesWithStatus("pending_reward").filter(isWanted).map(Number);
    setTimersFromRunningPlaces(filtered, unable);
    const startable = readPlacesWithStatus("can_start").filter(isWanted).map(Number);
    // A place that can start now is not waited for.
    if (startable.length > 0) clearTimer('minPowerPlacesTime');
    toStart.push(...startable);

    if (toStart.length === 0) {
        placesUnableToStart.clear();
    }
    logHHAuto("build popToStart : " + toStart);
    placesToStart.write(toStart);
    // A request from before this list says nothing about its places.
    targetedPlace.clear();
}

/** Goes to the list and works it. True: busy, the page changes or the claim waits. */
export async function collectPlaces(): Promise<boolean> {
    noteLockedPlace();
    const listPage = ConfigHelper.getHHScriptVars("pagesIDPowerplacemain");
    if (getPage() !== listPage) {
        logHHAuto("Navigating to powerplaces main page.");
        gotoPage(listPage);
        return true;
    }
    logHHAuto("On powerplaces main page.");
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");

    const order = readPageOrder();
    const claimButtons = findClaimButtons();
    if (claimButtons.length > 0) {
        await claimFirstReward(claimButtons);
        return true;
    }
    // The filter is read after readPageOrder, which rewrites it with "all places".
    buildStartList(order);
    resumeAutoLoop();
    return false;
}
