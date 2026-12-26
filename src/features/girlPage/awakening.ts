// awakening.ts -- awakens a girl at her level cap. The game loads the page anew after it.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { AJAX_IDLE_TIMEOUT_MS, waitForGameAnswer } from "../../game/ajaxTracker";
import { closeAwakeningPopup, findAwakenButton, findConfirmAwakening, readAwakeningText } from "../../game/girlPage";
import { readGemsAmount } from "../../game/pageData";
import type { KKHaremGirl } from "../../game/types/KKHaremGirl";
import { endHaremToolRun } from "../../mechanics/haremToolRun";
import { waitFor } from "../../mechanics/waitFor";

function countGems(girl: KKHaremGirl): number {
    return readGemsAmount()?.[girl.element]?.amount ?? 0;
}

export function hasGemsToAwaken(girl: KKHaremGirl): boolean {
    return countGems(girl) >= girl.awakening_costs;
}

/** For the log. */
export function describeGems(girl: KKHaremGirl): string {
    return `Number of gem needed in next awakening : ${girl.awakening_costs} / Gem in stock : ${countGems(girl)}`;
}

/** Opens the popup when the button is there and the gems suffice. */
function openAwakening(girl: KKHaremGirl): boolean {
    const button = findAwakenButton();
    if (button.length > 0 && hasGemsToAwaken(girl)) {
        logHHAuto('Awake for girl ' + girl.id_girl);
        button.trigger('click');
        return true;
    }
    logHHAuto(`Awake button for girl ${girl.id_girl}`
        + (button.length === 0 ? ' not found or not enabled' : ' shown, not enough gems')
        + ` (${countGems(girl)}/${girl.awakening_costs})`);
    return false;
}

/** For the run of a single girl, which ends when the game refuses. */
export function awakenOrEndRun(girl: KKHaremGirl): void {
    if (!openAwakening(girl)) return;
    setTimeout(() => {
        const button = findConfirmAwakening().filter(':not([disabled])');
        if (button.length > 0) {
            button.trigger('click');
            return;
        }
        logHHAuto('Confirmation awake button is not enabled');
        endHaremToolRun();
    }, randomInterval(500, 1000));
}

/** For a run that goes on without the awakening. True once it is confirmed. */
export async function awakenAndWait(girl: KKHaremGirl): Promise<boolean> {
    if (!openAwakening(girl)) return false;
    const label = `${girl.name} (${girl.id_girl})`;
    const button = await waitFor(() => {
        const shown = findConfirmAwakening();
        return shown.length > 0 ? shown : null;
    }, AJAX_IDLE_TIMEOUT_MS);
    if (!button) {
        logHHAuto(`Awakening popup for girl ${label} did not appear`);
        return false;
    }
    if (button.is('[disabled]')) {
        logHHAuto(`Awakening of girl ${label} refused by the game: ${readAwakeningText().slice(0, 160)}`);
        closeAwakeningPopup();
        return false;
    }
    button.first().trigger('click');
    await waitForGameAnswer();
    return true;
}
