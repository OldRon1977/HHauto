// requestPause.ts
//
// The pause between two requests of the script's own, so that a series of them
// does not reach the server at once. The pause between two clicks is
// core/randomPause.ts.

import { sleep } from "../core/sleep";

/** Resolves after `pauseMs` milliseconds. */
export function pauseBetweenRequests(pauseMs: number): Promise<void> {
    return sleep(pauseMs);
}
