// waitFor.ts
//
// Waiting for something that shows on the page: a popup, a tab's data, a
// button that gets enabled. For a click that sends a request the wait is
// waitForGameAnswer in game/ajaxTracker.ts.

import { nowMs } from "../core/clock";
import { sleep } from "../core/sleep";

/**
 * Polls `probe` until it returns a truthy value or `timeoutMs` has
 * passed. Resolves with that value, or null on timeout -- never waits
 * without a bound.
 */
export async function waitFor<T>(probe: () => T | null | undefined | false, timeoutMs: number, pollMs = 100): Promise<T | null> {
    const deadline = nowMs() + timeoutMs;
    for (;;) {
        const value = probe();
        if (value) return value;
        if (nowMs() >= deadline) return null;
        await sleep(pollMs);
    }
}
