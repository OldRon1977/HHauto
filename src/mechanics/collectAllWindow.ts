// collectAllWindow.ts
//
// The final window of an event, in which "collect all" takes every reward that
// is left: how long before the end it opens (the player's setting, in hours)
// and when to look again.
//
// Declares that setting. app/stateSetup.ts loads this file, so that it is
// registered whoever else imports it.
import { randomInterval } from "../core/random";
import { defineState } from "../core/state/defineState";
import { numberType } from "../core/state/stateTypes";

const collectAllHours = defineState({
    key: "Setting_collectAllTimer",
    kind: "setting",
    // Not the default for a text without a number: the menu stores what is in
    // the input at that moment. An emptied field reads as 0 and an unreadable
    // one as NaN, and neither opens the window.
    type: { ...numberType, parse: Number },
    default: 12,
    isValid: /^([1-9][0-9]|[1-9])$/,
    menu: { pattern: "[1-9][0-9]|[1-9]" },
});

/** Seconds before the end of an event at which the final window opens. */
export function getLimitTimeBeforeEnd(): number {
    return collectAllHours.read() * 3600;
}

/**
 * Whether the final window is open. getSecondsLeft answers 0 for an unknown end
 * as well as for one that is over; both keep it shut, because the sweep takes
 * what the player has not ticked in the collect list (#1846).
 */
export function isFinalWindowOpen(secondsToEnd: number): boolean {
    return secondsToEnd > 0 && secondsToEnd < getLimitTimeBeforeEnd();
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
