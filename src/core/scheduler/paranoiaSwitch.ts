// paranoiaSwitch.ts
//
// Setting_paranoia: whether the script alternates between bursts, in which it
// acts, and rests. The timer "paranoiaSwitch" runs until the next change.
//
// The setting's default is on: read() is true while nothing is stored, but
// getStoredValue gives undefined then, and a check for "true" takes that as
// off. The two agree once setDefaults has run.
import { defineState } from "../state/defineState";
import { booleanType } from "../state/stateTypes";
import { checkTimer, clearTimer } from "../timers/timers";

export const paranoiaEnabled = defineState({
    key: "Setting_paranoia",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: { onNewValue: () => clearTimer("paranoiaSwitch") },
});

/** Whether the current burst or rest is over and the change has not happened yet. */
export function isParanoiaSwitchDue(): boolean {
    return paranoiaEnabled.read() && checkTimer("paranoiaSwitch");
}
