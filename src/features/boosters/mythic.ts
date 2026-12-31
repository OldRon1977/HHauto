// mythic.ts -- filling the free mythic slots from the priority list. The rules
// are in README.md.

import { logHHAuto } from "../../core/log/log";
import { safeReload } from "../../game/PageNavigationService";
import type { BoosterItem } from "../../mechanics/boosterInventory";
import { findBoosterItem, isBoosterOwned, SANDALWOOD } from "../../mechanics/boosterInventory";
import { equipBooster, isEquipOnCooldown } from "../../mechanics/equipBooster";
import { readEquippedBoosters, storeConfirmedBoosters } from "../../mechanics/equippedBoosters";
import { freshPerfumeDoses, isSandalwoodAutomationActive } from "../../mechanics/sandalwood";
import { dismissConflictPopup, isConflictRemembered, readEquippedMythicIdentifiers, rememberConflict } from "./conflicts";
import { parseMythicList } from "./mythicList";
import { mythicPriority } from "./state";

/** The game offers this many mythic slots, one booster per kind. */
const MYTHIC_SLOTS = 5;

/**
 * Refusals after which a pass gives up. Every refusal costs a server request
 * and a popup, and each one is remembered, so the next pass picks up the
 * remaining entries -- nothing is lost by stopping early. Without this a long
 * list could fire a refusal for every remaining entry in a single pass.
 */
const CONFLICTS_PER_PASS = 3;

/** Doses assumed until the market is read, for any mythic but the perfume. */
const ASSUMED_DOSES = 99;

/** The priority list of the player; empty means off. */
export function readMythicList(): string[] {
    const text = mythicPriority.read();
    const list = parseMythicList(text);
    if (list.length === 0 && text.trim() !== "") {
        logHHAuto("Auto-equip mythic: no valid codes in '" + text + "', treating as off.");
    }
    return list;
}

/** Slots the list may fill now; one is kept for an automated perfume that is not on. */
function countFreeSlots(): number {
    let free = MYTHIC_SLOTS - readEquippedBoosters().mythic.length;
    if (isSandalwoodAutomationActive() && !readEquippedMythicIdentifiers().has(SANDALWOOD)) free -= 1;
    return Math.max(0, free);
}

/**
 * Whether a booster of the list could be equipped now. The perfume does not
 * count while it is automated (mechanics/sandalwood.ts puts it on).
 */
export function hasEquippableMythic(priorityList: string[]): boolean {
    if (priorityList.length === 0) return false;
    if (countFreeSlots() <= 0) return false;
    const isPerfumeAutomated = isSandalwoodAutomationActive();
    const equipped = readEquippedMythicIdentifiers();
    return priorityList.some((identifier) =>
        !(isPerfumeAutomated && identifier === SANDALWOOD)
        && !equipped.has(identifier)
        && !isConflictRemembered(identifier)
        && isBoosterOwned(identifier));
}

/**
 * The stored list is only read anew at the market: entering the booster at once
 * makes the slot count as taken for the rest of the pass and the scheduling.
 */
function storeAsEquipped(booster: BoosterItem): void {
    const equipped = readEquippedBoosters();
    // mechanics/gameAnswers.ts may have entered it from the same answer.
    if (equipped.mythic.some((entry) => entry.item?.identifier === booster.identifier)) return;
    // A wrong count for the perfume delays the next one by that many fights (#1874).
    const doses = booster.identifier === SANDALWOOD ? freshPerfumeDoses.read() : ASSUMED_DOSES;
    equipped.mythic.push({ item: booster, usages_remaining: doses });
    storeConfirmedBoosters(equipped);
    logHHAuto("Marked " + booster.name + " as equipped in storage (server says already equipped)");
}

/** Puts the listed boosters into free slots; true when at least one is on now. */
export async function equipMythicBoosters(priorityList: string[]): Promise<boolean> {
    if (priorityList.length === 0) return false;

    const isPerfumeAutomated = isSandalwoodAutomationActive();
    const equippedNow = readEquippedMythicIdentifiers();
    let free = countFreeSlots();

    if (free <= 0) {
        const isReserved = isPerfumeAutomated && !equippedNow.has(SANDALWOOD);
        logHHAuto("Auto-equip mythic: no free mythic slot"
            + (isReserved ? " (one slot is reserved for the Sandalwood automation)" : "")
            + ", leaving equipped boosters untouched.");
        return false;
    }

    // Don't fight a recent equip failure.
    if (isEquipOnCooldown()) {
        logHHAuto("Auto-equip mythic: equip on cooldown, skipping.");
        return false;
    }

    let isAnyEquipped = false;
    let isPopupLeftOpen = false;
    let conflicts = 0;
    for (const identifier of priorityList) {
        if (free <= 0) {
            logHHAuto("Auto-equip mythic: no free slot left for the remaining list entries.");
            break;
        }
        if (isPerfumeAutomated && identifier === SANDALWOOD) {
            logHHAuto("Auto-equip mythic: MB1 is managed by the Sandalwood automation, skipping.");
            continue;
        }
        if (equippedNow.has(identifier)) {
            logHHAuto("Auto-equip mythic: " + identifier + " already equipped, skipping.");
            continue;
        }
        if (isConflictRemembered(identifier)) {
            logHHAuto("Auto-equip mythic: " + identifier + " conflicts with the current mythic loadout, skipping until the equipped mythics change.");
            continue;
        }
        if (!isBoosterOwned(identifier)) {
            logHHAuto("Auto-equip mythic: " + identifier + " not in inventory, skipping.");
            continue;
        }
        const booster = findBoosterItem(identifier);
        if (!booster) {
            logHHAuto("Auto-equip mythic: could not resolve " + identifier + " from market data, skipping.");
            continue;
        }

        if (await equipBooster(booster)) {
            logHHAuto("Auto-equip mythic: successfully equipped " + booster.name);
            isAnyEquipped = true;
            free--;
            equippedNow.add(identifier);
            storeAsEquipped(booster);
            continue;
        }

        // Differently named boosters can carry the SAME in-game bonus; the game
        // then refuses the equip with a conflict popup. Not an error state.
        const popup = await dismissConflictPopup();
        if (popup === "none") {
            logHHAuto("Auto-equip mythic: failed to equip " + booster.name + ". Slot may be occupied server-side.");
            break;
        }
        if (popup === "leftOpen") isPopupLeftOpen = true;
        rememberConflict(identifier);
        conflicts++;
        logHHAuto("Auto-equip mythic: " + booster.name + " conflicts with an already equipped mythic booster, skipping it until the equipped mythics change.");
        if (conflicts >= CONFLICTS_PER_PASS) {
            logHHAuto("Auto-equip mythic: " + conflicts + " refusals this pass, stopping here."
                + " The remaining list entries are tried on the next pass, with these refusals remembered.");
            break;
        }
    }

    if (isPopupLeftOpen) {
        // Thanks to the conflict memory this happens at most once per loadout
        // change. safeReload waits for in-flight AJAX (e.g. the equips above).
        logHHAuto("Auto-equip mythic: reloading the page to clear the conflict popup.");
        safeReload();
    }
    return isAnyEquipped;
}
