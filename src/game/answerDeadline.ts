// answerDeadline.ts
//
// How long the script waits for an answer of the game that starts its next
// step. Without a deadline a lost answer leaves the run standing forever.
// Waiting for the answer itself is waitForGameAnswer in ajaxTracker.ts.

/** Runs `giveUp` after `deadlineMs` milliseconds, unless the returned function is called before. */
export function startAnswerDeadline(giveUp: () => void, deadlineMs: number): () => void {
    const timer = setTimeout(giveUp, deadlineMs);
    return () => { clearTimeout(timer); };
}
