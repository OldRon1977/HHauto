// equippedBoosters.ts
//
// Which boosters are on, as far as the script knows. League, Season, Pantheon
// and Penta Drill ask here before a fight that the player only wants boosted.
//
// The stored list is a copy: Module/Booster.ts refreshes it from the market
// page and keeps it current from the game's answers. A normal booster runs out
// at a server time (endAt), a mythic one after a number of uses, so an entry
// of a mythic booster counts as equipped for as long as it is in the list.
//
// Declares the stored list and the switch for equipping boosters on its own.
// config/HHStoredVars.ts loads this file, so that both are registered whoever
// else imports it.
import { defineState } from "../core/state/defineState";
import { booleanType, jsonType } from "../core/state/stateTypes";
import { getHHVars } from "../game/gameVars";

/** The game's own record of a booster; only the fields the script reads. */
interface BoosterRecord {
    item?: { identifier?: string };
}
export interface NormalBooster extends BoosterRecord {
    /** Server time in seconds. */
    endAt: number;
}
export interface MythicBooster extends BoosterRecord {
    usages_remaining?: number;
}
export interface EquippedBoosters {
    normal: NormalBooster[];
    mythic: MythicBooster[];
}

/** Whether the script equips missing boosters on its own. */
export const boosterAutoEquipEnabled = defineState({
    key: "Setting_autoEquipBoosters",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

const equippedBoosters = defineState({
    key: "Temp_boosterStatus",
    kind: "cache",
    // The entries are the game's and are not checked one by one.
    type: jsonType((value): value is EquippedBoosters =>
        typeof value === "object" && value !== null
        && "normal" in value && Array.isArray(value.normal)
        && "mythic" in value && Array.isArray(value.mythic)),
});

/** The stored list, expired normal boosters included; empty when none is stored. */
export function readEquippedBoosters(): EquippedBoosters {
    return equippedBoosters.read() ?? { normal: [], mythic: [] };
}

export function storeEquippedBoosters(boosters: EquippedBoosters): void {
    equippedBoosters.write(boosters);
}

/** True while at least one normal booster runs. Mythic boosters do not count. */
export function isAnyNormalBoosterActive(): boolean {
    const serverNow = getHHVars("server_now_ts");
    return readEquippedBoosters().normal.some((booster) => booster.endAt > serverNow);
}

/** True when the booster with this identifier ("B1", "MB1") is on. */
export function isBoosterEquipped(identifier: string): boolean {
    const { normal, mythic } = readEquippedBoosters();
    const serverNow = getHHVars("server_now_ts");
    return mythic.some((booster) => booster.item?.identifier === identifier)
        || normal.some((booster) => booster.item?.identifier === identifier && booster.endAt > serverNow);
}
