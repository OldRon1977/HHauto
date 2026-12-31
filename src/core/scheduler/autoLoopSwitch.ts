// autoLoopSwitch.ts
//
// Setting_master: the player's switch for the whole script.
//
// Temp_autoLoop: whether the auto-loop schedules its next tick. A navigation
// or an action that must not be interrupted switches it off, the loaded page
// switches it on again. Temp_autoLoopTimeMili: the pause between two ticks.
//
// Off does not stop a tick that is already scheduled, and on does not start
// the loop again once its last tick has ended: see autoLoopHold.ts and
// autoLoopResume.ts.
//
// The switch's default is on: read() is true while nothing is stored, but
// getStoredValue gives undefined then, and a check for "true" takes that as
// off. The two agree once setDefaults has run.
import { defineState } from "../state/defineState";
import { booleanType, numberType } from "../state/stateTypes";
import { getStoredValue } from "../storage/storage";

export const masterEnabled = defineState({
    key: "Setting_master",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const autoLoopEnabled = defineState({
    key: "Temp_autoLoop",
    kind: "session",
    type: booleanType,
    default: true,
});

export const autoLoopIntervalMs = defineState({
    key: "Temp_autoLoopTimeMili",
    kind: "session",
    type: numberType,
    default: 1000,
    storage: "Storage()",
});

/**
 * The interval as it is stored: NaN without one, where read() gives the
 * default. autoLoop() takes a missing interval for broken settings.
 */
export function readStoredIntervalMs(): number {
    return Number(getStoredValue(autoLoopIntervalMs.key));
}
