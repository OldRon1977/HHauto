// state.ts -- what the equipping leaves behind for the reloaded page and for
// a rollback, and the pieces marked to keep. The theme of the team is in
// mechanics/teamTheme.ts.

import { defineState } from "../../core/state/defineState";
import { booleanType, jsonType, stringListType } from "../../core/state/stateTypes";

/**
 * The pieces "Mark Keepers" decided to keep, as level-independent identity keys
 * (see keepKey, keep.ts). localStorage and a setting for the same reason as
 * pipelineOrder: it is a user decision, so it has to survive "clear temp
 * storage" and belongs in the settings export. It is what lets the marks
 * reappear on the upgrade page, which is a different page and where the
 * material is actually picked.
 */
export const keepKeys = defineState({
    key: "Temp_gearKeepKeys",
    kind: "setting",
    type: stringListType,
    default: [],
    storage: "localStorage",
});

/**
 * Open the armor tab: the market opens My Hero on Boosters, and the armor tab
 * is where the new stats show and where HH Gear is. Set before the script
 * leaves the page, cleared once the tab is open again.
 */
export const isArmorTabWanted = defineState({ key: "Temp_gearReopenArmorTab", kind: "session", type: booleanType });

export interface GearSwap {
    /** When it was done, in ms. */
    ts: number;
    slot: number;
    equipped: number;
    equippedName: string;
    /**
     * The rollback id. The id changes on every unequip, so it can only come
     * from the equip answer -- it is not the id the item had while it was worn.
     */
    unequipped: number | null;
    unequippedName: string | null;
}

export const gearSwaps = defineState({
    key: "Temp_gearSwapLog",
    kind: "persistent",
    type: jsonType((value): value is GearSwap[] => Array.isArray(value)),
    default: [],
});
