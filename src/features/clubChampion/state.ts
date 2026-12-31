// state.ts -- the settings of the club champion. His switch is in
// mechanics/championTimers.ts, building the team in mechanics/championTeam.ts.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

/** The tickets the player wants to spend on the club champion. */
export const ticketLimit = defineState({
    key: "Setting_autoClubChampMax",
    kind: "setting",
    // Not the default for a text without a number: the menu stores what is in
    // the input at that moment, and an emptied field counts as 0.
    type: { ...numberType, parse: Number },
    default: 999,
    menu: { pattern: "[0-9]+" },
});

/** Also fight a champion the player has not fought yet. */
export const forceStartEnabled = defineState({
    key: "Setting_autoClubForceStart",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextClubChampionTime") },
});
