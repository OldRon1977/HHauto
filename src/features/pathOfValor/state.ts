// state.ts -- the stored values of Path of Valor.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const povCollectEnabled = defineState({
    key: "Setting_autoPoVCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(povCollectables.key, "menuCollectableText");
            clearTimer("nextPoVCollectTime");
        },
    },
});

export const povCollectAllEnabled = defineState({
    key: "Setting_autoPoVCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const povCollectables = defineState({
    key: "Setting_autoPoVCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

export const povEndAtSeconds = defineState({
    key: "Temp_PoVEndDate",
    kind: "cache",
    type: numberType,
    storage: "localStorage",
});
