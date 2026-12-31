// equippedBoosters.ts
//
// Which boosters are on, as far as the script knows. League, Season, Pantheon
// and Penta Drill ask here before a fight that the player only wants boosted.
//
// The stored list is a copy: it is read from the market page here, and
// gameAnswers.ts keeps it current from the game's answers. A normal booster
// runs out at a server time (endAt), a mythic one after a number of uses, so an
// entry of a mythic booster counts as equipped for as long as it is in the list.
//
// Declares the stored list, its age and the switch for equipping boosters on
// its own. app/stateSetup.ts loads this file, so that they are registered
// whoever else imports it.
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { booleanType, jsonType, numberType } from "../core/state/stateTypes";
import { readServerNow } from "../game/gameVars";
import { readEquippedBoosterSlots } from "../game/market";

/** Another tab can change the equipped boosters, so the list is trusted for ten minutes. */
const TRUSTED_FOR_MS = 10 * 60 * 1000;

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

/** When the game last confirmed the list. */
const confirmedAtMs = defineState({ key: "Temp_boosterStatusLastUpdate", kind: "cache", type: numberType });

/** The stored list, expired normal boosters included; empty when none is stored. */
export function readEquippedBoosters(): EquippedBoosters {
    return equippedBoosters.read() ?? { normal: [], mythic: [] };
}

/** Stores a change the script worked out itself; the age of the list stays. */
export function storeEquippedBoosters(boosters: EquippedBoosters): void {
    equippedBoosters.write(boosters);
}

/** Stores a list the game has just confirmed. */
export function storeConfirmedBoosters(boosters: EquippedBoosters): void {
    equippedBoosters.write(boosters);
    confirmedAtMs.write(nowMs());
}

/** The list turned out to be wrong: read it from the market before relying on it. */
export function distrustEquippedBoosters(): void {
    confirmedAtMs.clear();
}

export function areEquippedBoostersTrusted(): boolean {
    const confirmedAt = confirmedAtMs.read();
    return confirmedAt !== undefined && nowMs() - confirmedAt < TRUSTED_FOR_MS;
}

let isLimitedToOneReading = false;
let isReadFromMarket = false;
let areSlotsOutdated = false;

/** From now on the slots are read once at most on this page: its handler asks at every tick. */
export function limitToOneReading(): void {
    isLimitedToOneReading = true;
}

/**
 * The script has equipped a booster, and the game does not redraw the slots for
 * it: read again on this page, they would drop the new booster from the list.
 */
export function stopReadingSlots(): void {
    areSlotsOutdated = true;
}

/** Stores what the slots of the market page show. */
export function readBoostersFromMarket(): void {
    if (areSlotsOutdated) return;
    if (isLimitedToOneReading) {
        if (isReadFromMarket) return;
        isReadFromMarket = true;
    }
    const { normal, mythic, ignored } = readEquippedBoosterSlots();
    logHHAuto(`Market: ${normal.length} normal and ${mythic.length} mythic boosters equipped`
        + (ignored > 0 ? `, ignored ${ignored} slots that hold no equipped booster` : ""));
    const serverNow = readServerNow();
    storeConfirmedBoosters({ normal: normal.map((slot) => ({ ...slot, endAt: serverNow + slot.expiration })), mythic });
}

/** True while at least one normal booster runs. Mythic boosters do not count. */
export function isAnyNormalBoosterActive(): boolean {
    const serverNow = readServerNow();
    return readEquippedBoosters().normal.some((booster) => booster.endAt > serverNow);
}

/** True when the booster with this identifier ("B1", "MB1") is on. */
export function isBoosterEquipped(identifier: string): boolean {
    const { normal, mythic } = readEquippedBoosters();
    const serverNow = readServerNow();
    return mythic.some((booster) => booster.item?.identifier === identifier)
        || normal.some((booster) => booster.item?.identifier === identifier && booster.endAt > serverNow);
}
