// state.ts -- the setting of the event marks.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";

export const hideOwnedGirlsEnabled = defineState({
    key: "Setting_hideOwnedGirls",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});
