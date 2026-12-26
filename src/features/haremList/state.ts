// state.ts -- the setting of the harem list and the choices of a list run.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";

export const missingGirlImagesEnabled = defineState({
    key: "Setting_showHaremAvatarMissingGirls",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** How far a list run goes. */
export interface RunOptions {
    goesToEnd?: boolean;
    paysLastGrade?: boolean;
}
