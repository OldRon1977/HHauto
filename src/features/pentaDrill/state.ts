// state.ts -- the stored values of the penta drill.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const pentaDrillEnabled = defineState({
    key: "Setting_autoPentaDrill",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextPentaDrillTime") },
});

export const pentaDrillCollectEnabled = defineState({
    key: "Setting_autoPentaDrillCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(pentaDrillCollectables.key, "menuCollectableText");
            clearTimer("nextPentaDrillCollectTime");
        },
    },
});

export const pentaDrillCollectAllEnabled = defineState({
    key: "Setting_autoPentaDrillCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const pentaDrillCollectables = defineState({
    key: "Setting_autoPentaDrillCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

/** The drills to keep. */
export const drillThreshold = defineState({
    key: "Setting_autoPentaDrillThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "[0-9]" },
});

/** The drills at which a run begins; 0 for no runs, one fight at a time. */
export const drillRunThreshold = defineState({
    key: "Setting_autoPentaDrillRunThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "10|[0-9]" },
});

export const returnDelaySeconds = defineState({
    key: "Setting_autoPentaDrillDelay",
    kind: "setting",
    type: numberType,
    default: 6,
    isValid: /^(1[0-9]|20|[3-9])$/,
    menu: { pattern: "1[0-9]|20|[3-9]" },
});

export const boostedOnlyEnabled = defineState({
    key: "Setting_autoPentaDrillBoostedOnly",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** True from the first fight at the run threshold until the drills are down to the threshold. */
export const isRunOngoing = defineState({
    key: "Temp_PentaDrillHumanLikeRun",
    kind: "session",
    type: booleanType,
});
