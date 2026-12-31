// paranoiaSwitch.ts
//
// Setting_paranoia: whether the script alternates between bursts, in which it
// acts, and rests. The timer "paranoiaSwitch" runs until the next change, which
// app/paranoia.ts makes. The other values here belong to that change.
//
// The setting's default is on: read() is true while nothing is stored, but
// getStoredValue gives undefined then, and a check for "true" takes that as
// off. The two agree once setDefaults has run.
import { defineState } from "../state/defineState";
import { booleanType, numberType, textType } from "../state/stateTypes";
import { checkTimer, clearTimer } from "../timers/timers";

export const paranoiaEnabled = defineState({
    key: "Setting_paranoia",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: { onNewValue: () => clearTimer("paranoiaSwitch") },
});

/** The lengths in seconds and the hours of the day; app/paranoia.ts describes the text. */
export const paranoiaSchedule = defineState({
    key: "Setting_paranoiaSettings",
    kind: "setting",
    type: textType,
    default: "140-320/Sleep:28800-30400|Active:250-460|Casual:1500-2700/6:Sleep|8:Casual|10:Active|12:Casual|14:Active|18:Casual|20:Active|22:Casual|24:Sleep",
});

/** Whether the energy that would overflow during a rest is spent before it. */
export const spendBeforeRestEnabled = defineState({
    key: "Setting_paranoiaSpendsBefore",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

/** False during a rest, undefined before the first burst of this tab. */
export const isBurstOngoing = defineState({ key: "Temp_burst", kind: "session", type: booleanType });

/** What the status panel shows, such as "Sleep rest". */
export const paranoiaStatus = defineState({ key: "Temp_pinfo", kind: "session", type: textType });

/** When the rest that is being prepared will end. */
export const restEndAtMs = defineState({ key: "Temp_NextSwitch", kind: "session", type: numberType });

/** Whether the current burst or rest is over and the change has not happened yet. */
export function isParanoiaSwitchDue(): boolean {
    return paranoiaEnabled.read() && checkTimer("paranoiaSwitch");
}
