// afterRedraw.ts
//
// The time the page gets to show what a click or an answer has changed, before
// the script reads or changes it. It is a fixed time and checks nothing. Where
// the script can tell that the page is ready, waitFor.ts is the better wait.
// The head start of a freshly loaded page is afterPageDrawn.ts.

/** Runs `run` after `redrawMs` milliseconds. The caller does not wait. */
export function afterRedraw(run: () => void, redrawMs: number): void {
    setTimeout(run, redrawMs);
}
