// state.ts -- the settings of the free bundles.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect, defineCollectList } from "../../mechanics/collectChoice";

export const freeBundlesCollectEnabled = defineState({
    key: "Setting_autoFreeBundlesCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(collectables, "menuDailyCollectableText");
            clearTimer("nextFreeBundlesCollectTime");
        },
    },
});

const collectables = defineCollectList("Setting_autoFreeBundlesCollectablesList");
