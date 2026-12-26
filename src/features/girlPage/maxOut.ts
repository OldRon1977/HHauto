// maxOut.ts -- gives a girl gifts or books: up to her next grade or awakening
// (maxOut), or all she can take, paid for with cash or gems (maxOutAll).

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { AJAX_IDLE_TIMEOUT_MS, waitForGameAnswer } from "../../game/ajaxTracker";
import {
    CONFIRM_MAX_OUT, declineMaxOutAll, findConfirmMaxOut, findMaxOutAllButton, findMaxOutButton, isInMaxOutPopup,
    MAX_OUT_ALL_POPUP, PAY_ALL_WITH_CASH, PAY_ALL_WITH_GEMS, readMaxOutAllCost, type GiftTab,
} from "../../game/girlPage";
import { HeroHelper } from "../../game/HeroHelper";
import type { KKHaremGirl } from "../../game/types/KKHaremGirl";
import { waitForPopupButton, waitForPopupClosed } from "../../mechanics/gamePopup";

export function canMaxOut(tab: string): boolean {
    return findMaxOutButton(tab).length > 0;
}

/** True once the game has answered the confirmation. */
export async function maxOut(tab: string, girl: KKHaremGirl): Promise<boolean> {
    const button = findMaxOutButton(tab);
    if (button.length === 0) {
        logHHAuto(`Max out button for ${tab} for girl ${girl.id_girl} not enabled`);
        return false;
    }
    logHHAuto(`Max out ${tab} for girl ${girl.id_girl}`);
    button.trigger('click');
    const confirmButton = await waitForPopupButton(CONFIRM_MAX_OUT, AJAX_IDLE_TIMEOUT_MS);
    if (!confirmButton) {
        logHHAuto('Confirm max out button not found');
        return false;
    }
    confirmButton.trigger('click');
    // The popup stays open after the game has filled the bar (measured), so
    // the answer to the click is the signal, not the popup.
    return waitForGameAnswer();
}

/** False when nothing was paid: the caller must not go on as if it had been. */
export async function maxOutAll(tab: GiftTab, girl: KKHaremGirl): Promise<boolean> {
    const label = `${girl.name} (${girl.id_girl})`;
    const button = findMaxOutAllButton(tab);
    if (button.length === 0) {
        logHHAuto(`Max out all button for ${tab} for girl ${label} not enabled`);
        return false;
    }
    button.trigger('click');
    // With an awakening ahead the button for the levels opens the popup of all
    // levels (books and gems), after the last one the popup for books (measured).
    const payButton = await waitForPopupButton(
        tab === 'affection' ? PAY_ALL_WITH_CASH : `${PAY_ALL_WITH_GEMS}, ${CONFIRM_MAX_OUT}`, AJAX_IDLE_TIMEOUT_MS);
    if (!payButton) {
        logHHAuto(`Max out all ${tab} for girl ${label}: payment button did not appear`);
        return false;
    }
    if (isInMaxOutPopup(payButton)) {
        logHHAuto(`Max out ${tab} (books only, no awakening left) for girl ${label}`);
        await clickAfterPause(payButton.first());
        await waitForGameAnswer();
        return true;
    }
    return tab === 'affection' ? payWithCash(payButton, label) : payWithGems(payButton, label);
}

async function clickAfterPause(button: JQuery<HTMLElement>): Promise<void> {
    await sleep(randomInterval(300, 600));
    button.trigger('click');
}

async function payWithCash(payButton: JQuery<HTMLElement>, label: string): Promise<boolean> {
    const cost = readMaxOutAllCost('soft_currency');
    const money = HeroHelper.getMoney();
    // The button stays enabled when the money falls short (measured).
    if (cost > money) {
        logHHAuto(`Max out all affection for girl ${label} costs ${cost}, more than the money (${money})`);
        declineMaxOutAll();
        return false;
    }
    logHHAuto(`Max out all affection (for ${cost}) for girl ${label}`);
    await clickAfterPause(payButton);
    // The popup closes with the answer, then the game opens the girl's quest (measured).
    return waitForPopupClosed(MAX_OUT_ALL_POPUP, AJAX_IDLE_TIMEOUT_MS);
}

async function payWithGems(payButton: JQuery<HTMLElement>, label: string): Promise<boolean> {
    logHHAuto(`Max out all experience (for ${readMaxOutAllCost('gems')} gems) for girl ${label}`);
    await clickAfterPause(payButton);
    await waitForGameAnswer();
    // Without enough gems the game asks once more.
    const askedAgain = findConfirmMaxOut();
    if (askedAgain.length > 0) {
        askedAgain.trigger('click');
        await waitForGameAnswer();
    }
    return true;
}
