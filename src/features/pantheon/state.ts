// state.ts -- the settings of the pantheon feature, and whether a run is on.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

/** GenericBattle and ParanoiaService read it by its key. */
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
    menu: {},
});

/** The worship at which a run begins; 0 for no runs, one fight at a time. */
export const worshipRunThreshold = defineState({
    key: "Setting_autoPantheonRunThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: {},
});

/** Booster reads it by its key. */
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
