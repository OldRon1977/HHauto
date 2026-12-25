// state.ts -- the stored values of Path of Glory.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const pogCollectEnabled = defineState({
    key: "Setting_autoPoGCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(pogCollectables.key, "menuCollectableText");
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

export const pogCollectables = defineState({
    key: "Setting_autoPoGCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

export const pogEndAtSeconds = defineState({
    key: "Temp_PoGEndDate",
    kind: "cache",
    type: numberType,
    storage: "localStorage",
});
