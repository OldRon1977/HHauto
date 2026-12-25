// sleep.ts
//
// A fixed pause. It paces clicks; it does not stand in for an answer of the
// game. Waiting for something that shows on the page is mechanics/waitFor.ts,
// waiting for a request is waitForGameAnswer in game/ajaxTracker.ts.

/** Resolves after `durationMs` milliseconds. */
export function sleep(durationMs: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, durationMs);
    });
}
