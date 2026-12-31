// heroArmor.ts -- the hero's armor on the market page: what is worn, the whole
// inventory, and the request that puts a piece on.

import { safeJsonParse } from "../core/json";
import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "./ajax";
import { parseArmorItem } from "./armor";
import type { ArmorItem, RawArmor } from "./armor";
import { readArmorInventory } from "./pageData";

/** Hard stop for the inventory walk. The test account held 1614 armors; at
 *  the page sizes the game uses that is well under 100 requests. A cap this
 *  side of infinity keeps a changed response shape from looping forever. */
const MAX_INVENTORY_PAGES = 120;

/** The items the hero is wearing, read from the equipped panel. Present and
 *  complete on every market tab, so this does not depend on the armor tab
 *  being open. */
export function readWornArmor(): ArmorItem[] {
    return $('#equiped .armor div[id_item]').toArray().flatMap((slot) => {
        const raw = safeJsonParse<unknown>(slot.dataset.d ?? '', null);
        // true: these objects carry id_member_armor_equipped and no
        // id_member_armor at all.
        const item = raw ? parseArmorItem(raw, true) : null;
        return item ? [item] : [];
    });
}

/** The inventory's slots on the market's armor tab, with the item in each. */
export function findInventorySlots(): { id: number; slot: HTMLElement }[] {
    return $('#player-inventory-armor .slot[id_item]').toArray()
        .map((slot) => ({ id: Number(slot.getAttribute('id_item')), slot }));
}

/**
 * One request without a time limit; null when sending it throws. A refusal
 * never answers, see ajax.ts.
 */
function send<T>(request: Record<string, unknown>, onThrow?: (error: unknown) => void): Promise<T | null> {
    return new Promise<T>((resolve) => {
        getHHAjax()!(request, resolve);
    }).catch((error) => {
        onThrow?.(error);
        return null;
    });
}

/**
 * Every armor in the inventory, or null when it cannot be read as a whole.
 *
 * The first page arrives with the document as `player_inventory.armor`;
 * the rest come from `market_get_armor`, which takes the last id seen.
 *
 * The response is `{items: [...], success: true}` with an empty `items`
 * marking the end of the list -- the same contract `onInventoryAnswer`
 * (features/market/sellLoading.ts) relies on. Anything else ends in null: a
 * choice that silently sees a third of the inventory would quietly equip the
 * wrong items.
 */
export async function fetchArmorInventory(): Promise<ArmorItem[] | null> {
    if (!getHHAjax()) {
        logHHAuto('Gear: shared.general.hh_ajax is missing, aborting -- nothing was changed.');
        return null;
    }

    const seenIds = new Set<number>();
    const items: ArmorItem[] = [];
    // Returns the last id the page carried -- including entries that
    // parseArmorItem rejects (girl equipment shares the inventory), so
    // paging keeps advancing instead of asking for the same page again.
    const collect = (page: unknown[]): number => {
        let lastId = 0;
        for (const raw of page) {
            const id = Number((raw as { id_member_armor?: unknown } | null)?.id_member_armor);
            if (Number.isFinite(id)) lastId = id;
            const item = parseArmorItem(raw as RawArmor);
            if (!item || seenIds.has(item.id_member_armor)) continue;
            seenIds.add(item.id_member_armor);
            items.push(item);
        }
        return lastId;
    };

    const firstPage = readArmorInventory();
    if (!Array.isArray(firstPage)) {
        logHHAuto('Gear: player_inventory.armor is not an array on this page, aborting.');
        return null;
    }
    let lastId = collect(firstPage);
    for (let requestCount = 1; requestCount <= MAX_INVENTORY_PAGES; requestCount++) {
        const answer = await send<{ items?: unknown }>({ action: 'market_get_armor', id_member_armor: lastId },
            (error) => logHHAuto('Gear: market_get_armor could not be sent, aborting after ' + items.length + ' items: ' + error));
        if (!answer) return null;
        if (!Array.isArray(answer.items)) {
            logHHAuto('Gear: unexpected market_get_armor response, aborting after '
                + items.length + ' items. Keys: ' + Object.keys(answer).join(','));
            return null;
        }
        const nextId = collect(answer.items);
        // The end is an empty page (id 0) or the same page once more: the
        // game repeats it when the cursor stops moving.
        if (nextId === 0 || nextId === lastId) {
            logHHAuto('Gear: read ' + items.length + ' armors from the inventory in ' + requestCount + ' request(s).');
            return items;
        }
        lastId = nextId;
    }
    logHHAuto('Gear: the inventory has no end at the ' + MAX_INVENTORY_PAGES
        + '-request cap, aborting after ' + items.length + ' items.');
    return null;
}

interface EquipAnswer {
    success?: boolean;
    /** The piece that came off, under the id it has in the inventory now. */
    unequipped_armor?: { id_member_armor?: number };
}

/** Puts a piece of the inventory on; null when sending the request throws. */
export function equipArmor({ id_member_armor, rarity }: ArmorItem): Promise<EquipAnswer | null> {
    return send<EquipAnswer>({ action: 'market_equip_armor', id_member_armor, rarity },
        (error) => logHHAuto('Gear: equip call failed: ' + error));
}
