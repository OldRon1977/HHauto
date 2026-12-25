// state.ts -- the stored values of Double Penetration.

import { defineState } from "../../core/state/defineState";
import { booleanType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const doublePenetrationCollectEnabled = defineState({
    key: "Setting_autodpEventCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(doublePenetrationCollectables.key, "menuCollectableText");
            // Not the name of the collect timer, nextDpEventCollectTime.
            clearTimer("nextdpEventCollectTime");
        },
    },
});

export const doublePenetrationCollectables = defineState({
    key: "Setting_autodpEventCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

export const doublePenetrationCollectAllEnabled = defineState({
    key: "Setting_autodpEventCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});
