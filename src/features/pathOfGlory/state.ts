// state.ts -- the stored values of Path of Glory.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect, defineCollectList } from "../../mechanics/collectChoice";

export const pogCollectEnabled = defineState({
    key: "Setting_autoPoGCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(pogCollectables, "menuCollectableText");
            clearTimer("nextPoGCollectTime");
        },
    },
});

export const pogCollectAllEnabled = defineState({
    key: "Setting_autoPoGCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const pogCollectables = defineCollectList("Setting_autoPoGCollectablesList");

export const pogEndAtSeconds = defineState({
    key: "Temp_PoGEndDate",
    kind: "cache",
    type: numberType,
    storage: "localStorage",
});
