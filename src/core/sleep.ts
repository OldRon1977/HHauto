// sleep.ts
//
// A fixed pause. It does not stand in for an answer of the game. The pause
// between two clicks is core/randomPause.ts, waiting for something that shows
// on the page is mechanics/waitFor.ts, waiting for a request is
// waitForGameAnswer in game/ajaxTracker.ts.

/** Resolves after `durationMs` milliseconds. */
export function sleep(durationMs: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, durationMs);
    });
}
