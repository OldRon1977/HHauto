// state.ts -- the settings of the daily goals feature.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect, defineCollectList } from "../../mechanics/collectChoice";

export const dailyGoalsCollectEnabled = defineState({
    key: "Setting_autoDailyGoalsCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(dailyGoalsCollectables, "menuDailyCollectableText");
            clearTimer("nextDailyGoalsCollectTime");
        },
    },
});

export const dailyGoalsCollectables = defineCollectList("Setting_autoDailyGoalsCollectablesList");

export const compactDailyGoalsEnabled = defineState({
    key: "Setting_compactDailyGoals",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});
