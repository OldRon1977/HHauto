// rewardTrack.ts
//
// Claiming a reward track: whether its pass is owned, which tiers to take,
// and claiming them one after another. Tracks whose reward popup reloads the
// page claim one reward per page load instead, with closeReloadingRewardPopup
// (rewardPopup.ts). Which track does what, and why:
// docs/reference/mechanics-catalogue.md, section 6.
//
// The selectors and globals of a track come from the caller.
//
// Used by: potionsPath.ts, features/seasonal, features/season, features/pentaDrill,
//          features/doublePenetration, features/pathOfAttraction

import { logHHAuto } from "../core/log/log";
import { randomInterval } from "../core/random";
import { waitForGameAnswer } from "../game/ajaxTracker";
import { getHHVars } from "../game/gameVars";
import { readRewardType } from "../game/rewardSlot";
import { closeRewardPopupIfAny } from "./rewardPopup";
import { waitFor } from "./waitFor";

/** Where the game says whether the pass is owned: its globals, else the purchase element. */
export interface PassSource {
    readonly globals: readonly string[];
    readonly purchase: string;
}

/** Selectors for the slots still to claim inside one tier, per half. */
export interface TierHalves {
    readonly free: string;
    readonly paid: string;
}

// How long to look for the reward popup once the claim has been answered.
// Measured on the test account: the popup was up 14-38 ms after the answer
// (Seasonal, Penta Drill); a refused claim brings none.
const CLAIM_POPUP_WAIT_MS = 2000;

/**
 * Whether the pass is owned. Any global that is set decides; only where all
 * are missing does the purchase element: the game shows it while the pass is
 * not owned and hides or removes it after a purchase on the page, so absent
 * or hidden means owned.
 *
 * The state class of the pass row cannot stand for ownership: without a pass
 * the pass half reads claimable on several tracks (measured). It counts as
 * open only when the pass is owned and its state says open.
 */
export function ownsPass({ globals, purchase }: PassSource): boolean {
    let known = false;
    for (const name of globals) {
        const value = getHHVars(name, false);
        if (value === null || value === undefined) continue;
        known = true;
        if (value === true || Number(value) === 1) return true;
    }
    if (known) return false;
    // The game hides it with .hide(), an inline display:none.
    return $(purchase).filter((_, e) => (e as HTMLElement).style.display !== 'none').length === 0;
}

/**
 * Whether a tier whose one claim button takes both halves is to be
 * collected: every slot of every open half must be on the collect list.
 * A tier with no open half that can be read is left alone.
 */
export function pickTier(tier: HTMLElement, halves: TierHalves, isPassOwned: boolean,
                         rewardsToCollect: string[], collectAnyway: boolean, tierNb: string | null): boolean {
    const freeSlots = $(halves.free, tier).toArray();
    const paidSlots = isPassOwned && halves.paid ? $(halves.paid, tier).toArray() : [];
    const parts = [freeSlots.length ? "free" : "", paidSlots.length ? "paid" : ""].filter(Boolean).join(" + ");
    if (collectAnyway) {
        logHHAuto("Adding for collection tier (" + (parts || "all") + ") : " + tierNb);
        return true;
    }
    if (!parts) {
        logHHAuto("Can't add tier " + tierNb + " as no open reward was found in it");
        return false;
    }
    const types = freeSlots.concat(paidSlots).map(slot => readRewardType(slot));
    if (types.every(type => rewardsToCollect.includes(type))) {
        logHHAuto("Adding for collection tier (" + parts + ") : " + tierNb + " (" + types.join(", ") + ")");
        return true;
    }
    logHHAuto("Can't add tier " + tierNb + " as not every reward of its " + parts + " half is to be collected (" + types.join(", ") + ")");
    return false;
}

/**
 * Claim the given tier buttons one after another, then call onDone.
 *
 * The game ignores a claim click while the previous claim is unanswered:
 * with the server answering after 3 s, one request went out for five
 * tiers and the rest stayed open (measured on Path of Valor). So each
 * click waits for its answer, then closes the reward popup the answer
 * opens, and only then claims the next tier. A popup looked for at a
 * fixed time after the click was missed on a slow server and stayed over
 * the page after the last claim (#1931).
 *
 * The callers hold the auto-loop until onDone and do not wait for the
 * promise, so a click handler of the game that fails on closing the popup
 * is caught here: the next tier follows, and onDone runs in any case.
 */
export async function claimInTurn(buttons: HTMLElement[], onDone: () => void): Promise<void> {
    if (buttons.length > 0) {
        logHHAuto("Collecting tier : " + buttons[0].getAttribute('tier'));
        buttons[0].click();
        buttons.shift();
        await waitForGameAnswer();
        try {
            await waitFor(() => closeRewardPopupIfAny(false), CLAIM_POPUP_WAIT_MS);
        } catch (error) {
            logHHAuto("Could not close the reward popup: " + error);
        }
        setTimeout(() => { claimInTurn(buttons, onDone); }, randomInterval(300, 500));
    } else {
        onDone();
    }
}
