// withAutoLoopHeld.ts -- Run a task with the auto-loop kept out.
//
// Both ways of autoLoopHold.ts are needed: the switch stops new ticks, the
// hold keeps a tick that runs anyway from navigating away in the middle.
//
// Used by: features/gear/teamGearPreview.ts, features/gear/teamGearRun.ts,
//   features/team/rubricButtons.ts

import { holdAutoLoop, releaseAutoLoopHold } from "./autoLoopHold";
import { kickAutoLoop } from "./autoLoopKick";
import { autoLoopEnabled, autoLoopIntervalMs } from "./autoLoopSwitch";

/** A loop that was on goes on afterwards, also when the task throws; one that
 *  was off stays off. */
export async function withAutoLoopHeld<T>(holder: string, task: () => Promise<T>): Promise<T> {
    const wasEnabled = autoLoopEnabled.read();
    if (wasEnabled) autoLoopEnabled.write(false);
    holdAutoLoop(holder);
    try {
        return await task();
    } finally {
        releaseAutoLoopHold();
        if (wasEnabled) {
            autoLoopEnabled.write(true);
            kickAutoLoop(autoLoopIntervalMs.read() || 1000);
        }
    }
}
