// state.ts -- the settings of the missions feature.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

export const missionsEnabled = defineState({
    key: "Setting_autoMission",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextMissionTime") },
});

export const missionsCollectEnabled = defineState({
    key: "Setting_autoMissionCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const missionsKobansFirstEnabled = defineState({
    key: "Setting_autoMissionKFirst",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const missionsLongestFirstEnabled = defineState({
    key: "Setting_invertMissions",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const compactMissionsEnabled = defineState({
    key: "Setting_compactMissions",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});
