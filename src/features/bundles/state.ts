// state.ts -- the setting of the free bundles.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

export const freeBundlesCollectEnabled = defineState({
    key: "Setting_autoFreeBundlesCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => clearTimer("nextFreeBundlesCollectTime"),
    },
});
