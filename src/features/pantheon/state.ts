// state.ts -- the settings of the pantheon feature, and whether a run is on.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

export const pantheonEnabled = defineState({
    key: "Setting_autoPantheon",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextPantheonTime") },
});

/** The worship to keep. */
export const worshipThreshold = defineState({
    key: "Setting_autoPantheonThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "[0-9]" },
});

/** The worship at which a run begins; 0 for no runs, one fight at a time. */
export const worshipRunThreshold = defineState({
    key: "Setting_autoPantheonRunThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "10|[0-9]" },
});

export const boostedOnlyEnabled = defineState({
    key: "Setting_autoPantheonBoostedOnly",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** True from the first fight at the run threshold until the worship is down to the threshold. */
export const isRunOngoing = defineState({
    key: "Temp_PantheonHumanLikeRun",
    kind: "session",
    type: booleanType,
});
