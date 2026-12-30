// autoLoopKick.ts -- The one place where a tick of the auto-loop is scheduled:
// the first one, the next one after each tick, and the restart after a module
// has switched the loop off for an action.
//
// A module that sets `Temp_autoLoop` to "false" for the length of an action
// has to start the loop again afterwards, and the obvious way to do that --
// importing autoLoop -- closes an import cycle: the loop imports the pipeline,
// and the pipeline every feature (ADR-008 / ARCH-001).
//
// So the reference comes from the boot path instead.
//
// This file imports nothing on purpose. A leaf cannot join a cycle, so the
// seam can never become the problem it was written to solve -- not even for
// the storage read that supplies the delay, which is why the delay is the
// caller's to pass.
//
// Used by: app/autoLoop.ts, app/pageStart.ts, autoLoopResume.ts, features/league,
//   features/pachinko, features/quest, withAutoLoopHeld.ts,
//   features/seasonTarget, app/workPause.ts, mechanics/equipBooster.ts;
//   wired in index.ts

let kick: () => void = () => {};

/** Wired once from the boot path with the real autoLoop. */
export function setAutoLoopKick(fn: () => void) {
    kick = fn;
}

/**
 * Restart the auto-loop after `delayMs`.
 *
 * The reference is read when the timer fires, not when it is scheduled, so a
 * kick scheduled before the boot path wired one still runs the real loop.
 */
export function kickAutoLoop(delayMs: number) {
    setTimeout(() => kick(), delayMs);
}
