// playerDefaults.ts -- the defaults the player saved with "Save as default".
//
// A value that is missing gets the player's default before the declared one
// (setHHStoredVarToDefault).
import { defineState } from "./defineState";
import { isRecord, jsonType } from "./stateTypes";

/**
 * The stored text of each value by its full key. A setting that was never
 * written is saved as null, so only the outer shape is checked: one such entry
 * must not cost the player all the others.
 */
export const playerDefaults = defineState({
    key: "Setting_saveDefaults",
    kind: "setting",
    type: jsonType((value): value is Record<string, string | null> => isRecord(value)),
    storage: "localStorage",
});
