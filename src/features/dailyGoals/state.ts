// state.ts -- the settings of the daily goals feature.

import { defineState } from "../../core/state/defineState";
import { booleanType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const dailyGoalsCollectEnabled = defineState({
    key: "Setting_autoDailyGoalsCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(dailyGoalsCollectables.key, "menuDailyCollectableText");
            clearTimer("nextDailyGoalsCollectTime");
        },
    },
});

export const dailyGoalsCollectables = defineState({
    key: "Setting_autoDailyGoalsCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

export const compactDailyGoalsEnabled = defineState({
    key: "Setting_compactDailyGoals",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});
