// girlArmor.ts -- the girls' equipment on the team page: the shape of a piece,
// the inventory, and the requests that put a piece on and take it off.
//
// Measured on a live account: the inventory comes from girl_equipment_list,
// one slot at a time and paged ({items, items_count}). The list does not
// depend on id_girl -- two girls got the same items in the same order -- so it
// is read once per slot. Every move hands out new ids: the item put on gets a
// new id_girl_armor_equipped, the one taken off a new id_girl_armor.

import { logHHAuto } from "../core/log/log";
import { randomPause } from "../core/randomPause";
import { callGame } from "./ajax";

/**
 * What an item gives its wearer.
 *
 * - caracs: the shown stats.
 * - resonance_bonuses: an object keyed by class/element/figure with an
 *   `identifier` field; an array (instead of object) means "no bonuses".
 */
export type EquipmentItem = {
    caracs: {
        carac1?: number;
        carac2?: number;
        carac3?: number;
        damage?: number;
        defense?: number;
        ego?: number;
    };
    resonance_bonuses?:
        | {
              class?: { identifier: string | number };
              element?: { identifier: string | number };
              figure?: { identifier: string | number };
          }
        | unknown[];
};

/** One piece of girl equipment as the game sends it. The inventory list
 *  (girl_equipment_list) and the worn armor (availableGirls[].armor) share
 *  these fields; only the id differs. */
export interface GirlGearItem extends EquipmentItem {
    /** Inventory item. */
    id_girl_armor?: number | string;
    /** Worn item. */
    id_girl_armor_equipped?: number | string;
    slot_index: number | string;
    level: number | string;
    rarity: string;
    /** Base stats: the shown stats are these times the level, rounded. */
    armor?: EquipmentItem["caracs"];
    skin?: { name?: string };
}

export const GIRL_GEAR_SLOTS = [1, 2, 3, 4, 5, 6] as const;

/** Pages per slot before giving up. A cap this side of infinity keeps a
 *  changed response shape from paging forever; the page size is not known
 *  (the test account's whole inventory fit on the first page). */
const MAX_PAGES_PER_SLOT = 200;

const TIMEOUT_MS = 20_000;

const SORTING = { sort_by: 'rarity', sorting_order: 'desc' };

/** Every item not worn by anyone, all six slots. Null when it cannot be read as
 *  a whole: an answer does not have the expected shape, or a slot has no end.
 *  `showProgress` hears how many a slot has so far. */
export async function fetchGirlInventory(
    idGirl: number, showProgress?: (slot: number, count: number) => void,
): Promise<GirlGearItem[] | null> {
    const byId = new Map<number, GirlGearItem>();
    for (const slot of GIRL_GEAR_SLOTS) {
        let count = 0;
        for (let page = 1; page <= MAX_PAGES_PER_SLOT; page++) {
            const answer = await callGame<{ items?: GirlGearItem[]; items_count?: number | string }>({
                action: 'girl_equipment_list', slot_index: slot, ...SORTING, page, id_girl: idGirl,
            }, TIMEOUT_MS);
            if (!answer || !Array.isArray(answer.items)) {
                logHHAuto(`Team gear: girl_equipment_list gave no item list for slot ${slot}, page ${page}.`);
                return null;
            }
            for (const item of answer.items) byId.set(Number(item.id_girl_armor), item);
            count += answer.items.length;
            showProgress?.(slot, count);
            if (answer.items.length === 0 || count >= Number(answer.items_count || 0)) break;
            if (page === MAX_PAGES_PER_SLOT) {
                logHHAuto(`Team gear: slot ${slot} has no end after ${page} pages, ${count} item(s).`);
                return null;
            }
            await randomPause(250, 450);
        }
    }
    return [...byId.values()];
}

interface MoveAnswer {
    success?: boolean;
    equipped_armor?: GirlGearItem;
    unequipped_armor?: GirlGearItem | GirlGearItem[] | null;
}

/** The id the piece that came off has in the inventory now. */
function readReleasedId({ unequipped_armor }: MoveAnswer): number | undefined {
    const item = Array.isArray(unequipped_armor) ? unequipped_armor[0] : unequipped_armor;
    return item && item.id_girl_armor !== undefined ? Number(item.id_girl_armor) : undefined;
}

/** Puts a piece of the inventory on a girl. Null when the game does not do
 *  it, else the new inventory id of the piece she wore before. */
export async function equipGirlArmor(idGirl: number, idGirlArmor: number): Promise<{ releasedId: number | undefined } | null> {
    const answer = await callGame<MoveAnswer>({
        action: 'girl_equipment_equip', id_girl: idGirl, id_girl_armor: idGirlArmor, ...SORTING,
    }, TIMEOUT_MS);
    if (!answer || answer.success === false || !answer.equipped_armor) return null;
    return { releasedId: readReleasedId(answer) };
}

/** Takes a worn piece off. Its new inventory id, undefined when the game does
 *  not do it. */
export async function unequipGirlArmor(idEquipped: number): Promise<number | undefined> {
    const answer = await callGame<MoveAnswer>({
        action: 'girl_equipment_unequip', id_girl_armor_equipped: idEquipped, ...SORTING,
    }, TIMEOUT_MS);
    return answer && answer.success !== false ? readReleasedId(answer) : undefined;
}
