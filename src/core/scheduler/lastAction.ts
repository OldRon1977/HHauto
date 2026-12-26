// lastAction.ts -- Temp_lastActionPerformed: the block that acted last, "none"
// after an idle tick. A block may only go on while no other one is in between.
//
// AutoLoop reads it at the start of a tick and writes it at the end, over what
// was written in between. The harem tools write it too, between two ticks or
// before they leave the page.
//
// Declares the value. config/HHStoredVars.ts loads this file, so that it is
// registered whoever else imports it; AutoLoop still uses it by its key.
import { defineState } from "../state/defineState";
import { textType } from "../state/stateTypes";

export const lastAction = defineState({
    key: "Temp_lastActionPerformed",
    kind: "session",
    type: textType,
    default: "none",
});
