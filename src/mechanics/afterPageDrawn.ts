// afterPageDrawn.ts
//
// The head start the page gets before the script marks or reads it. It is a
// fixed time and checks nothing. Where the script can tell that the page is
// ready, waitFor.ts is the better wait.
//
// Used by: app/pageHandlers.ts, app/pageStart.ts, features/market/visit.ts

const DRAW_MS = 500;

/** Runs `run` once the page has had `drawMs` milliseconds to draw itself. The caller does not wait. */
export function afterPageDrawn(run: () => void, drawMs = DRAW_MS): void {
    setTimeout(run, drawMs);
}
