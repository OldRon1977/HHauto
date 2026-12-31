// gamePopup.ts
//
// Popups of the game: waiting for the confirm button, waiting until the popup
// has gone, closing one that has no button. The reward popup has its own
// buttons and is closed in rewardPopup.ts. Places that close popups
// differently, and why: docs/reference/mechanics-catalogue.md, section 5.
//
// Used by: features/boosters/conflicts.ts, features/girlPage

import { logHHAuto } from "../core/log/log";
import { waitForGameAnswer } from "../game/ajaxTracker";
import { waitFor } from "./waitFor";

/**
 * Waits until a popup's confirm button is there, after the popup's own
 * request has answered. The selector says what counts as ready (enabled,
 * visible). Null when it does not appear. `timeoutMs` bounds each of the two
 * waits, not their sum.
 */
export async function waitForPopupButton(selector: string, timeoutMs: number): Promise<JQuery<HTMLElement> | null> {
    await waitForGameAnswer(timeoutMs);
    return waitFor(() => {
        const button = $(selector);
        return button.length > 0 ? button : null;
    }, timeoutMs);
}

/** Waits until the popup has gone, which is how the game confirms a payment. */
export async function waitForPopupClosed(popupSelector: string, timeoutMs: number): Promise<boolean> {
    const closed = await waitFor(() => $(popupSelector).filter(':visible').length === 0, timeoutMs);
    if (!closed) logHHAuto(`${popupSelector} still open after ${timeoutMs}ms`);
    return !!closed;
}

/**
 * Closes the popup `content` is in: a click on its <close>, then Escape, each
 * with up to `timeoutMs` for `content` to leave the page. A popup that
 * survives both is removed from the page and false returned: the game does
 * not know it is gone, so the caller decides whether to reload.
 *
 * Measured on the game's error popup, #simple_text_popup in a .popup_wrapper
 * under #common-popups: a jQuery click on <close class="closable"> closes it,
 * and so does a synthetic Escape keydown (the popup is created with
 * close_on_esc). Removing only the inner .popup leaves the wrapper behind,
 * and only a reload clears that.
 */
export async function closeGamePopup(label: string, content: HTMLElement, timeoutMs: number): Promise<boolean> {
    const box = content.closest<HTMLElement>('.popup_wrapper')
        ?? content.closest<HTMLElement>('[class*="popup"], [id*="popup"], #sliding-popups > *')
        ?? content.parentElement;
    const hasGone = () => waitFor(() => !content.isConnected, timeoutMs);

    $(box ?? content).find('close.closable, close').first().trigger('click');
    if (await hasGone()) {
        logHHAuto(`${label} closed.`);
        return true;
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    if (await hasGone()) {
        logHHAuto(`${label} closed with Escape.`);
        return true;
    }
    logHHAuto(`${label} did not close, removing it (`
        + (box ? box.tagName + (box.id ? "#" + box.id : "") + (box.className ? "." + String(box.className).split(" ").join(".") : "") : "?") + ").");
    box?.remove();
    return false;
}
