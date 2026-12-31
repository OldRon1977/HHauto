// state.ts -- what the equipping leaves behind for the reloaded page and for
// a rollback, the pieces marked to keep, and what the two upgrade runs still
// have to do. The theme of the team is in
// mechanics/teamTheme.ts.

import { defineState } from "../../core/state/defineState";
import { booleanType, jsonType, stringListType } from "../../core/state/stateTypes";

/**
 * The pieces "Mark Keepers" decided to keep, as level-independent identity keys
 * (see keepKey, keep.ts). localStorage and a setting for the same reason as
 * chosenBlockOrder: it is a user decision, so it has to survive "clear temp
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

/** One item an upgrade run still has to level. */
export interface UpgradeQueueEntry {
    id: number;
    name: string;
    slot: number;
    /** When the queue was last written, in ms; an old queue is dropped. */
    startedAt?: number;
    /** How often the hand-over tried to open the item, see upgradeRun.ts. */
    tries?: number;
    /** "Level-up gear" only: the money the run must leave. */
    moneyToKeep?: number;
}

const upgradeQueueType = jsonType((value): value is UpgradeQueueEntry[] => Array.isArray(value));

/** Empty unless the player pressed "Upgrade Gear": the script does nothing at
 *  all on the upgrade page while this is empty. */
export const heroUpgradeQueue = defineState({
    key: "Temp_gearUpgradeQueue", kind: "persistent", type: upgradeQueueType, default: [],
});

/** The same for "Level-up gear" on the team page; its own key so the market
 *  and the girl page, which hand the two runs on, never take the other's. */
export const girlUpgradeQueue = defineState({
    key: "Temp_girlGearUpgradeQueue", kind: "persistent", type: upgradeQueueType, default: [],
});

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
