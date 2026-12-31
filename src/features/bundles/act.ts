// act.ts -- claims the free bundles in the shop popup: open it with the "+" on
// the home page, look through its tabs, claim one, start over, until no free
// button is left.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { afterRandomPause, randomPause } from "../../core/randomPause";
import { resumeAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { setTimer } from "../../core/timers/timers";
import { AJAX_IDLE_TIMEOUT_MS } from "../../game/ajaxTracker";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import {
    findBundleSubTabs, findBundleTabs, findFreeBundleButtons, findShopCloseElement, findShopPlusButton,
} from "../../game/paymentPopup";
import { closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import { waitFor } from "../../mechanics/waitFor";
import { readExpirySeconds } from "./read";
import { freeBundlesCollectEnabled } from "./state";

// One walk through the popup at a time. Measured 2026-09-09: the pipeline
// entered the collector three times within four seconds, each entry pressing
// the "+" again. The popup then held its content twice over -- the free-button
// count read 32 where a plain page read showed 16, and it fell by 2 per claim
// -- and two walks reported "Free bundle collection finished" in the same
// second. Six game-side exceptions landed inside that doubled walk, two of them
// "Cannot read properties of undefined (reading 'daily')", the period-deal
// sub-tab both walks were clicking at once. Nothing was lost, but the second
// walk has no work of its own to do.
//
// A timestamp rather than a flag, so a walk that dies before its finish path
// cannot silence the collector: the steps of a walk are 1.5 to 2.5 seconds
// apart, so one that has not finished within a minute is gone.
const WALK_ABANDONED_MS = 60_000;
let collectionStartedAt = 0;

function finishWalk(message: string, nextCollectSeconds: number): void {
    collectionStartedAt = 0;
    logHHAuto(message);
    setTimer('nextFreeBundlesCollectTime', nextCollectSeconds);
    findShopCloseElement().trigger('click');
    logHHAuto("setting autoloop to true");
    resumeAutoLoop();
}

/** Clicks the first free button of the popup, if there is one. */
function claimFirstFreeBundle(): boolean {
    const buttons = findFreeBundleButtons();
    if (buttons.length === 0) return false;
    logHHAuto("Free Bundles found: " + buttons.length);
    logHHAuto("Collecting bundle n°" + buttons[0].getAttribute('product'));
    buttons[0].click();
    return true;
}

/** The first sub tab is the one already shown. */
function claimFromSubTabs(): boolean {
    const subTabs = findBundleSubTabs();
    if (subTabs.length === 0) return false;
    logHHAuto("Sub tabs found, switching to next one");
    for (let subTabIndex = 1; subTabIndex < subTabs.length; subTabIndex++) {
        subTabs[subTabIndex].click();
        logHHAuto("Looking in sub tabs '" + $(subTabs[subTabIndex]).attr('period_deal') + "'.");
        if (claimFirstFreeBundle()) return true;
    }
    return false;
}

function claimFromTabs(tabs: JQuery<HTMLElement>): boolean {
    for (let tabIndex = 0; tabIndex < tabs.length; tabIndex++) {
        tabs[tabIndex].click();
        logHHAuto("Looking in tabs '" + $(tabs[tabIndex]).attr('type') + "'.");
        if (claimFirstFreeBundle() || claimFromSubTabs()) return true;
    }
    return false;
}

async function walkShopPopup(): Promise<void> {
    // The shop popup opens with the answer to load_payment_methods. Measured
    // with the server answering after 3.2 s: a fixed 1.4-1.8 s wait found no
    // tabs, clicked the close cross before the popup existed, and the popup
    // then stayed open over the page. Wait for the tabs, then look through them.
    await waitFor(() => findBundleTabs().length > 0, AJAX_IDLE_TIMEOUT_MS);
    await randomPause(400, 700);
    for (;;) {
        const tabs = findBundleTabs();
        if (tabs.length === 0) {
            finishWalk("No bundle tabs in popup, wait one hour.", 60 * 60);
            return;
        }
        if (!claimFromTabs(tabs)) {
            finishWalk("Free bundle collection finished.", readExpirySeconds() + randomInterval(3600, 4000));
            return;
        }
        // Both delays count from the click.
        afterRandomPause(closeRewardPopupIfAny, 500, 800);
        await randomPause(1500, 2500);
    }
}

/** Ends a run that failed; it is tried again in an hour. */
function giveUp(err: unknown): void {
    const message = err instanceof Error ? err.message : String(err);
    collectionStartedAt = 0;
    logHHAuto(`ERROR during free bundles run: ${message}, retry in 1h`);
    setTimer('nextFreeBundlesCollectTime', randomInterval(3600, 4000));
}

export function collectFreeBundles(): void {
    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDHome")) {
        logHHAuto("Navigating to home page.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
        return;
    }
    try {
        if (!freeBundlesCollectEnabled.read()) {
            logHHAuto("Error autoFreeBundlesCollect not activated.");
            return;
        }
        if (collectionStartedAt > 0 && nowMs() - collectionStartedAt < WALK_ABANDONED_MS) {
            logHHAuto("Free bundle collection already running, not starting a second one.");
            return;
        }
        const plusButton = findShopPlusButton();
        if (plusButton.length > 0) {
            logHHAuto("click button for popup.");
            plusButton.trigger('click');
        } else {
            logHHAuto("No button for popup. Try again in 5h.");
            setTimer('nextFreeBundlesCollectTime', randomInterval(4 * 60 * 60, 6 * 60 * 60));
            return;
        }
        collectionStartedAt = nowMs();
        logHHAuto("setting autoloop to false");
        autoLoopEnabled.write(false);
        // The walk goes on after this function has returned, so the catch below
        // does not see its errors.
        walkShopPopup().catch((err: unknown) => {
            giveUp(err);
            resumeAutoLoop();
        });
    } catch (err) {
        giveUp(err);
    }
}
