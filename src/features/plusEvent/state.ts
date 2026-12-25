// state.ts -- the stored values of the regular event.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";

export const eventChestCollectEnabled = defineState({
    key: "Setting_collectEventChest",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});
