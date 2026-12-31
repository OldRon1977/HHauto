// captureOpenedWindow.ts
//
// Getting hold of a tab the game opens after a click.
//
// Used by: features/ads/act.ts

import { WindowOpener } from "../game/windowOpener";
import { waitFor } from "./waitFor";

/**
 * Temporarily wrap `win.open`, run `clickFn` and return the captured window
 * handle. The game's cross-promo redirect does NOT open the ad tab
 * synchronously inside the click (it fires a tracking request first), so the
 * wrapper stays installed for up to `timeoutMs` and resolves as soon as the
 * first `open` call happens. The original `open` is ALWAYS restored
 * (try/finally), even if `clickFn` throws or the timeout expires, so no other
 * window.open user is affected. Pure/host-agnostic so it can be unit-tested
 * with a mock opener.
 */
export async function captureOpenedWindow(win: WindowOpener, clickFn: () => void, timeoutMs = 8000, pollMs = 200): Promise<Window | null> {
    let handle: Window | null = null;
    const original = win.open;
    win.open = function (this: unknown, ...args: unknown[]): Window | null {
        const w = original.apply(win, args) as Window | null;
        if (!handle) handle = w;
        return w;
    } as WindowOpener["open"];
    try {
        clickFn();
        return await waitFor(() => handle, timeoutMs, pollMs);
    } finally {
        win.open = original;
    }
}
