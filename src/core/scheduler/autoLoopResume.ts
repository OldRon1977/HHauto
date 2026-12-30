// autoLoopResume.ts -- Switch the auto-loop back on after an action and start it.
//
// Setting Temp_autoLoop to "false" stops autoLoop() from scheduling its next
// tick; it reads the flag only at its end (autoLoopHold.ts). Setting it back
// to "true" therefore restarts nothing once that tick has ended -- the loop
// stays dead until a reload (#1908). Switching it on and kicking it belong
// together, which is what this does, with the player's loop interval.
//
// Not every place that switches the loop back on uses this. Some kick with a
// delay of their own, some only when no tick is scheduled, some rely on the
// navigation that follows: docs/reference/mechanics-catalogue.md, section 8.
//
// Used by: features/bundles/act.ts, features/pathOfAttraction/act.ts,
//   features/doublePenetration/act.ts, features/pachinko/orbRun.ts,
//   rewardPopup.ts, features/placeOfPower/collect.ts
//   resumeIdleAutoLoop: features/market/sale.ts
import { isTickOpen, kickAutoLoop } from "./autoLoopKick";
import { autoLoopEnabled, readStoredIntervalMs } from "./autoLoopSwitch";

/** Temp_autoLoop on, and a tick after the player's loop interval. */
export function resumeAutoLoop(): void {
    autoLoopEnabled.write(true);
    // Without a stored interval the kick comes at once instead of after the
    // default, and autoLoop() then restores the defaults.
    kickAutoLoop(readStoredIntervalMs());
}

/**
 * The same for an action that may end before the tick that was open at its
 * start: that tick finds the switch on and goes on by itself.
 */
export function resumeIdleAutoLoop(): void {
    if (isTickOpen()) autoLoopEnabled.write(true);
    else resumeAutoLoop();
}
