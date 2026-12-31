// state.ts -- the settings of the champions. Their switch is in
// mechanics/championTimers.ts, building the team in mechanics/championTeam.ts.

import { defineState } from "../../core/state/defineState";
import { booleanType, listType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

/** The ids of the champions to fight. */
export const championFilter = defineState({
    key: "Setting_autoChampsFilter",
    kind: "setting",
    type: listType,
    default: ["1", "2", "3", "4", "5", "6"],
    menu: { pattern: "[1-6](;[1-6])*", onNewValue: () => clearTimer("nextChampionTime") },
});

/** Also fight a champion nobody has started. */
export const forceStartEnabled = defineState({
    key: "Setting_autoChampsForceStart",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextChampionTime") },
});

/** Start a champion when his next stage gives an event girl. */
export const forceStartForEventGirlEnabled = defineState({
    key: "Setting_autoChampsForceStartEventGirl",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** Buy tickets with quest energy. */
export const ticketPurchaseEnabled = defineState({
    key: "Setting_autoChampsUseEne",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});
