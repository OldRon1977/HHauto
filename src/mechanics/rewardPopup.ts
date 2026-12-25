// rewardPopup.ts -- Close the game's reward popup.
//
// The game shows a claimed reward in `#rewards_popup` (or a popup of the
// page's own, passed as popupId) with a blue OK button; a won girl brings a
// purple button beside a blue `#redirect-to-harem`, and the blue one would
// leave the page for the harem.
//
// RewardHelper imports EventModule and LoveRaidManager, so a module that
// EventModule reaches cannot import it without closing an import cycle
// (ADR-008); it can import this file. RewardHelper keeps static methods that
// hand over to these, so the specs that spy on RewardHelper see every call.
//
// Three modules close the popup with code of their own, and each does
// something these functions do not: Quest clicks the first blue or purple
// button, Sultry Mysteries clicks a blue redirect-to-harem as well, Boss Bang
// takes any `.blue_button_L`, not only a button. Moving them here would
// change what they click.
//
// Used by: rewardTrack.ts, RewardHelper.ts, features/pathOfAttraction/act.ts,
//   features/bundles/act.ts, features/livelyScene/act.ts, features/seasonal/act.ts
import { logHHAuto } from "../core/log/log";
import { resumeAutoLoop } from "../core/scheduler/autoLoopResume";
import { sleep } from "../core/sleep";
import { safeReload } from "../game/PageNavigationService";

// closeReloadingRewardPopup: polls rather than a deadline, so a test with a
// stubbed sleep runs a bounded number of rounds.
const RELOADING_POPUP_POLL_MS = 250;
const RELOADING_POPUP_POLLS = 60;
const RELOADING_POPUP_RELOAD_WAIT_MS = 10000;

export function closeRewardPopupIfAny(logging = true, popupId = ''): boolean {
    const rewardQuery = `div#${popupId != '' ? popupId : 'rewards_popup'} button.blue_button_L:not([disabled]):visible`;
    if ($(rewardQuery).length > 0) {
        if ($(rewardQuery).attr('id') === 'redirect-to-harem') {
            logHHAuto("Redirect to harem button detected.");
            return closeGirlRewardPopupIfAny(logging, popupId);
        }
        if (logging) logHHAuto(`Close reward popup ${popupId != '' ? popupId : 'rewards_popup'}.`);
        $(rewardQuery).trigger('click');
        return true;
    }
    return false;
}

export function closeGirlRewardPopupIfAny(logging = true, popupId = ''): boolean {
    const rewardQuery = `div#${popupId != '' ? popupId : 'rewards_popup'} button.purple_button_L:not([disabled]):visible`;
    if ($(rewardQuery).length > 0) {
        if (logging) logHHAuto(`Close girl reward popup ${popupId != '' ? popupId : 'rewards_popup'}.`);
        $(rewardQuery).trigger('click');
        return true;
    }
    return false;
}

/**
 * Close the reward popup of a claim whose close reloads the page, and make
 * sure the run goes on when it does not.
 *
 * Path of Attraction and Lively Scene hand the game's popup
 * `redirectUrl = location.href`: closing it reloads the page, and the
 * reload is what continues the sweep. Both switch autoLoop off for the
 * claim, so a popup the script never closes leaves nothing running -- no
 * tick, no reload, until the player reloads by hand (#1908).
 *
 * The popup follows the claim's AJAX answer. Measured on the PoA page
 * with the answer held back 3.5 s: the popup came at about 4 s, after both
 * of the fixed-time looks the collector used to take (300-800 ms and
 * 1.3-2.3 s after the click), and the page stood still for the 75 s
 * watched. So the popup is waited for, up to the same 15 s the AJAX-idle
 * wait allows a slow claim.
 *
 * No popup within that: autoLoop goes back on and the next tick decides.
 * Popup closed but the page still here after the reload wait: reload it
 * the way the game would have. Neither path reloads without a popup, so
 * a claim that keeps failing cannot turn into a reload loop.
 */
export async function closeReloadingRewardPopup(): Promise<void> {
    let closed = false;
    for (let poll = 0; poll < RELOADING_POPUP_POLLS && !closed; poll++) {
        closed = closeRewardPopupIfAny();
        if (!closed) await sleep(RELOADING_POPUP_POLL_MS);
    }
    if (!closed) {
        logHHAuto(`Reward popup did not appear within ${RELOADING_POPUP_POLLS * RELOADING_POPUP_POLL_MS / 1000}s, restarting the loop.`);
        resumeAutoLoop();
        return;
    }
    await sleep(RELOADING_POPUP_RELOAD_WAIT_MS);
    logHHAuto("Page did not reload after the reward popup closed, reloading it.");
    safeReload();
}
