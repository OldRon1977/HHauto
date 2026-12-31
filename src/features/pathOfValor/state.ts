// state.ts -- the stored values of Path of Valor.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect, defineCollectList } from "../../mechanics/collectChoice";

export const povCollectEnabled = defineState({
    key: "Setting_autoPoVCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(povCollectables, "menuCollectableText");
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

export const povCollectables = defineCollectList("Setting_autoPoVCollectablesList");

export const povEndAtSeconds = defineState({
    key: "Temp_PoVEndDate",
    kind: "cache",
    type: numberType,
    storage: "localStorage",
});
