// TimeHelper.ts
//
// When the collect-all sweeps before the end of an event run: how long before
// the end they start (setting collectAllTimer) and when to look again.
//
// Used by: the reward tracks and events that collect everything at the end,
//          Service/Pipeline.config.ts

import { randomInterval } from "../core/random";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK } from "../config/StorageKeys";
import { getStoredValue } from "../core/storage/storage";

export function getLimitTimeBeforeEnd(){
    return Number(getStoredValue(HHStoredVarPrefixKey+SK.collectAllTimer)) * 3600;
}

/**
 * Delay for re-arming a collect-all timer. Rewards keep arriving inside the
 * final window -- a league fight can reach the next tier after the sweep --
 * so two points must not be skipped by a fixed delay:
 * - the opening of the window, while it lies ahead;
 * - a last sweep 10 to 15 minutes before the end, while there is time left
 *   for it. Inside those last 20 minutes the delay stays as it is, so the
 *   script does not look again every few minutes until the end.
 * An unknown or expired end (0) leaves the delay as it is.
 */
export function collectAllDelay(delay: number, secondsToEnd: number): number {
    if (secondsToEnd <= 0) return delay;
    const untilWindow = secondsToEnd - getLimitTimeBeforeEnd();
    if (untilWindow > 0) return Math.min(delay, untilWindow + randomInterval(60, 180));
    if (secondsToEnd > 20 * 60) return Math.min(delay, secondsToEnd - randomInterval(10 * 60, 15 * 60));
    return delay;
}
