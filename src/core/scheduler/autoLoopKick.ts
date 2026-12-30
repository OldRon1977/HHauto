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

let kick: () => void | Promise<void> = () => {};
/** The ticks that are scheduled or still at work. */
let openTicks = 0;
let isTickScheduled = false;

/** Wired once from the boot path with the real autoLoop. */
export function setAutoLoopKick(fn: () => void | Promise<void>) {
    kick = fn;
}

/**
 * Whether a tick is scheduled or at work. It reads `Temp_autoLoop` at its end
 * and goes on by itself; a kick beside it would start a second chain.
 */
export function isTickOpen(): boolean {
    return openTicks > 0;
}

async function runTick(): Promise<void> {
    isTickScheduled = false;
    try {
        await kick();
    } finally {
        openTicks--;
    }
}

/**
 * Restart the auto-loop after `delayMs`. With a tick already scheduled that
 * one stands: every tick schedules the next, so a second one would go on as a
 * second chain beside the first until the page changes.
 *
 * The reference is read when the timer fires, not when it is scheduled, so a
 * kick scheduled before the boot path wired one still runs the real loop.
 */
export function kickAutoLoop(delayMs: number) {
    if (isTickScheduled) return;
    isTickScheduled = true;
    openTicks++;
    setTimeout(() => { void runTick(); }, delayMs);
}
