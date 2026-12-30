// ajax.ts
//
// Calling the game's server through its own hh_ajax, and listening to the
// answers of the calls the game makes itself.
//
// Used by: every module that sends an action to the game;
//          mechanics/gameAnswers.ts and blessingsPopup.ts for listening.

import { logHHAuto } from "../core/log/log";

export function getHHAjax() {
    return unsafeWindow.shared?.general?.hh_ajax;
}

/** Whether the game has its hh_ajax on this page. */
export function canCallGame(): boolean {
    return !!getHHAjax();
}

/**
 * One hh_ajax call as a promise: the answer, or null on the error callback,
 * on a throw, after `timeoutMs`, or when hh_ajax is missing. `onThrow` sees
 * the error of a throw before null is returned.
 *
 * What the game's hh_ajax does (read in its shared.js, not measured): it
 * calls the success callback only when the answer carries success: true,
 * never calls the error callback, and shows its own error popup on a
 * refusal. So a refused call ends here through the timeout. Detecting the
 * popup instead (watchForRefusal below) or a timeout for the calls that have
 * none would change what those callers do; see
 * docs/reference/mechanics-catalogue.md, section 3.
 */
export function callGame<T>(params: Record<string, unknown>, timeoutMs: number, onThrow?: (err: unknown) => void): Promise<T | null> {
    const ajax = getHHAjax();
    if (!ajax) return Promise.resolve(null);
    return new Promise(resolve => {
        let settled = false;
        const settle = (value: T | null) => { if (!settled) { settled = true; resolve(value); } };
        setTimeout(() => settle(null), timeoutMs);
        try {
            ajax(params, (data: T) => settle(data), () => settle(null));
        } catch (err) {
            if (onThrow) onThrow(err);
            settle(null);
        }
    });
}

const REFUSAL_CHECK_MS = 200;
const countErrorPopups = (): number => document.querySelectorAll('#simple_text_popup').length;

/**
 * Watches for the game refusing a call. A refused call reaches neither
 * callback: the game's hh_ajax hands success: false to its own error handler,
 * which only shows #simple_text_popup (measured on a refused booster equip,
 * and read in the game's shared.js). One more of these popups than at the
 * start is the refusal.
 *
 * Start it before sending, so that a popup already on screen is not taken for
 * the answer. Calls `onRefused` at most once; the returned function ends the
 * watch and has to be called when the answer or a timeout came first, because
 * the watch has no end of its own.
 *
 * The popup does not say which call it belongs to: with two calls in flight,
 * both watches report it.
 */
export function watchForRefusal(onRefused: () => void): () => void {
    const popupsBefore = countErrorPopups();
    const timer = setInterval(() => {
        if (countErrorPopups() <= popupsBefore) return;
        clearInterval(timer);
        onRefused();
    }, REFUSAL_CHECK_MS);
    return () => clearInterval(timer);
}

const ACTION_TIMEOUT_MS = 20_000;

/**
 * Sends an action whose caller has to go on whatever the game does: exactly
 * one of the two callbacks runs. `onRefused` comes at the game's error popup
 * or 20 s without an answer; an answer after that is dropped. Nobody closes
 * that popup while the script plays, and closing it reloads the page, so a
 * caller that depends on the page reloads it itself.
 */
export function sendGameAction<T>(params: Record<string, unknown>, onAnswer: (answer: T) => void, onRefused: () => void): void {
    let isSettled = false;
    const settle = (goOn: () => void) => {
        if (isSettled) return;
        isSettled = true;
        clearTimeout(timeout);
        stopRefusalWatch();
        goOn();
    };
    const refuse = (reason: string) => settle(() => {
        logHHAuto(`Request ${String(params.action)}: ${reason}.`);
        onRefused();
    });
    const timeout = setTimeout(() => refuse(`no answer after ${ACTION_TIMEOUT_MS / 1000} s`), ACTION_TIMEOUT_MS);
    const stopRefusalWatch = watchForRefusal(() => refuse("refused by the game (error popup)"));
    getHHAjax()!(params, (answer: T) => settle(() => onAnswer(answer)));
}

/** A request that matched the pattern, so its data is the text of its parameters. */
type AnsweredRequest = JQuery.AjaxSettings & { data: string };

/** Calls back for every answered request whose data matches `pattern`; refused ones are dropped. */
export function onAjaxResponse<Answer>(
    pattern: RegExp,
    callback: (response: Answer, opt: AnsweredRequest, xhr: JQuery.jqXHR, evt: JQuery.TriggeredEvent) => void,
) {
    $(document).ajaxComplete((evt, xhr, opt) => {
        if (opt && opt.data && opt.data.search && ~opt.data.search(pattern)) {
            if (!xhr || !xhr.responseText || !xhr.responseText.length) {
                return
            }
            const responseData = JSON.parse(xhr.responseText)
            if (!responseData || !responseData.success) {
                return
            }
            return callback(responseData, opt as AnsweredRequest, xhr, evt)
        }
    })
}
