// act.ts -- takes one reward ad of the home page: click it, close the tab it
// opens, confirm the reward. Also closes the page's own ad.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { afterRandomPause, randomPause } from "../../core/randomPause";
import { setTimer } from "../../core/timers/timers";
import {
    closeHomeAd, findRewardAdButtons, findRewardConfirmButton, isHomeAdOpen, readRewardAdName,
} from "../../game/ads";
import { safeReload } from "../../game/PageNavigationService";
import { getPageWindowOpener } from "../../game/windowOpener";
import { captureOpenedWindow } from "../../mechanics/captureOpenedWindow";
import { waitFor } from "../../mechanics/waitFor";

const REWARD_WAIT_MS = 60_000;
/** How long after a click a confirm button is taken for the one of the ad. */
const LATE_REWARD_MS = 10 * 60_000;

let lastClickAtMs = 0;

function findLateRewardButton(): HTMLElement | null {
    return nowMs() - lastClickAtMs < LATE_REWARD_MS ? findRewardConfirmButton() : null;
}

/** Whether there is an ad to click or the reward of the last one to confirm. */
export function isRewardInReach(): boolean {
    return findRewardAdButtons().length > 0 || findLateRewardButton() !== null;
}

function lookAgainSoon(): void {
    setTimer("nextAdsTime", randomInterval(5, 10));
}

function confirmReward(button: HTMLElement): void {
    button.click();
    // Before the reload, which the timer has to survive.
    lookAgainSoon();
    logHHAuto("Ads: reloading the page so the next reward ad can appear.");
    safeReload();
}

/** Clicks the ad and closes its tab. False when no tab was seen. */
async function visitAd(button: HTMLElement): Promise<boolean> {
    lastClickAtMs = nowMs();
    const tab = await captureOpenedWindow(getPageWindowOpener(), () => button.click());
    if (!tab) {
        logHHAuto("Ads: no ad-tab handle captured, waiting for the reward confirm anyway.");
        return false;
    }
    await randomPause(3000, 5000);
    try {
        tab.close();
    } catch (err) {
        logHHAuto("Ads: could not close ad tab: " + String(err));
    }
    return true;
}

/** One reward. False when neither a tab nor a reward showed up. */
export async function takeRewardAd(): Promise<boolean> {
    const lateReward = findLateRewardButton();
    if (lateReward) {
        logHHAuto("Ads: confirming pending reward (OK).");
        confirmReward(lateReward);
        return true;
    }

    // There is one: the block runs only while isRewardInReach says so.
    const [ad, ...waiting] = findRewardAdButtons();
    logHHAuto(`Ads: clicking reward ad ('Try it now', id ${readRewardAdName(ad)}). ${waiting.length} more waiting.`);
    const hasSeenTab = await visitAd(ad);

    const reward = await waitFor(findRewardConfirmButton, REWARD_WAIT_MS, 500);
    if (reward) {
        logHHAuto("Ads: reward available, confirming (OK).");
        confirmReward(reward);
        return true;
    }
    if (!hasSeenTab) {
        logHHAuto("Ads: no ad tab and no reward confirm (popup blocker?). Backing off.");
        setTimer("nextAdsTime", randomInterval(20 * 60, 30 * 60));
        return false;
    }
    logHHAuto("Ads: reward confirm (OK) not visible yet, will retry shortly.");
    lookAgainSoon();
    return true;
}

export function closeHomeAdLater(): void {
    if (isHomeAdOpen()) afterRandomPause(closeHomeAd, 3000, 5000);
}
