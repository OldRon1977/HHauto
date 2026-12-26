// state.ts -- the setting of the girl's page.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";

export const skillButtonsEnabled = defineState({
    key: "Setting_showHaremSkillsButtons",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});
