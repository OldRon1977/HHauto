// randomPause.ts
//
// The pause between two clicks, of a different length each time. It paces the
// script; it does not stand in for an answer of the game (see core/sleep.ts
// for the waits that do).

import { randomInterval } from "./random";
import { sleep } from "./sleep";

/** Resolves after a random time from minMs to maxMs, both included. */
export function randomPause(minMs: number, maxMs: number): Promise<void> {
    return sleep(randomInterval(minMs, maxMs));
}

/** Runs `run` after a random time from minMs to maxMs, for callers that do not wait. */
export function afterRandomPause(run: () => void, minMs: number, maxMs: number): void {
    setTimeout(run, randomInterval(minMs, maxMs));
}
