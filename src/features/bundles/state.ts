// state.ts -- the settings of the free bundles.

import { defineState } from "../../core/state/defineState";
import { booleanType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const freeBundlesCollectEnabled = defineState({
    key: "Setting_autoFreeBundlesCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(collectables.key, "menuDailyCollectableText");
            clearTimer("nextFreeBundlesCollectTime");
        },
    },
});

const collectables = defineState({
    key: "Setting_autoFreeBundlesCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});
