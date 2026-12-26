// settledClick.ts -- clicking a game button that sends a state-changing request.

import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import {
    AJAX_IDLE_SETTLE_MS, AJAX_IDLE_TIMEOUT_MS, awaitServerSettleAfterPost, releasePostMutex, waitForAjaxIdle,
} from "../game/ajaxTracker";

/**
 * Clicks the button and waits until the server is done. The caller holds the
 * mutex that serialises such requests (#1598,
 * docs/decisions/ADR-003-ajax-post-mutex.md); it is released here. `label`
 * names the request in the log when its answer takes too long.
 */
export async function clickAndSettle(button: JQuery<HTMLElement>, label?: string): Promise<void> {
    await sendAndSettle(() => { button.trigger('click'); }, label);
}

/**
 * The same for a click of the caller's own: a link needs a real one. When send
 * returns a promise, the request counts as open at least until that is done.
 */
export async function sendAndSettle(send: () => void | Promise<void>, label?: string): Promise<void> {
    const startedAtMs = nowMs();
    const answered = send();
    if (answered) await answered;
    const isIdle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
    const durationMs = nowMs() - startedAtMs;
    releasePostMutex();
    if (isIdle) await awaitServerSettleAfterPost(durationMs);
    else if (label) logHHAuto(`${label} AJAX still busy after ${AJAX_IDLE_TIMEOUT_MS}ms, skipping settle`);
}
