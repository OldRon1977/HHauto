// market.ts
//
// The market page's own objects: the handlers the game bound with its jQuery,
// its slot builder and its armor inventory. These call into the game or change
// its data, so they are not among the plain readers of pageData.ts.
//
// Also the slots of the equipped boosters, and the request that equips one.
import { getHHAjax } from "./ajax";
import { addNutakuSession } from "./PageNavigationService";

/** What the game stores on the slot of an equipped booster; only the fields the script reads. */
export interface EquippedBoosterSlot {
    id_member_booster_equipped: number;
    /** Seconds left. */
    expiration: number;
    usages_remaining?: number;
    item?: { identifier?: string };
}

/**
 * The slots of the equipped boosters on the market page.
 *
 * The boosters to buy or to equip wear the very same `slot ... mythic` classes
 * under #player-inventory-booster. Measured: an equipped one carries
 * id_member_booster_equipped, lifetime, expiration and usages_remaining, one
 * of the inventory price_buy and none of those. Taken for an equipped one, it
 * has no dose count, and Sandalwood is never put on again (#1874).
 */
export function readEquippedBoosterSlots(): { normal: EquippedBoosterSlot[], mythic: EquippedBoosterSlot[], ignored: number } {
    const read = (selector: string) => $(selector).toArray().map((slot) => $(slot).data('d') as Partial<EquippedBoosterSlot> | undefined);
    const isEquipped = (data: Partial<EquippedBoosterSlot> | undefined): data is EquippedBoosterSlot =>
        data?.id_member_booster_equipped != null;
    const normal = read('#equiped .booster .slot:not(.empty):not(.mythic)');
    const mythic = read('#equiped .booster .slot:not(.empty).mythic');
    return {
        normal: normal.filter(isEquipped),
        mythic: mythic.filter(isEquipped),
        ignored: [...normal, ...mythic].filter((data) => !isEquipped(data)).length,
    };
}

/**
 * Asks the game to equip a booster of the inventory, from whatever page: the
 * request goes out as if from the market. A refusal reaches neither callback,
 * see watchForRefusal in ajax.ts.
 */
export function sendBoosterEquip(itemId: string | number, onAnswer: (answer: { success?: boolean }) => void,
    onError: (error: unknown) => void): void {
    const { pathname, search, hash } = window.location;
    window.history.replaceState(null, '', addNutakuSession('/shop.html'));
    getHHAjax()!({ action: "market_equip_booster", id_item: itemId, type: "booster" }, onAnswer, onError);
    window.history.replaceState(null, '', addNutakuSession(pathname + search + hash));
}

type GameJQuery = {
    _data?: (element: Element, name: string) => Record<string, unknown[] | undefined> | undefined;
};

/**
 * How many handlers the game's jQuery (not the script's own $) holds on the
 * element for the event. null when that jQuery cannot tell.
 */
export function countGameHandlers(element: Element, eventName: string): number | null {
    const gameJQuery = (unsafeWindow as unknown as { jQuery?: GameJQuery }).jQuery;
    if (typeof gameJQuery?._data !== 'function') return null;
    return gameJQuery._data(element, 'events')?.[eventName]?.length ?? 0;
}

/** A new instance of the market's slot builder, or null without that class. */
export function createMarketSlots(): { buildItemHtml(item: unknown): string } | null {
    const shop = unsafeWindow.shop;
    if (!shop?.MarketSlots) return null;
    return new shop.MarketSlots();
}

/** Adds loaded items to the page's armor inventory, when it has one. */
export function appendToArmorInventory(items: unknown[]): void {
    unsafeWindow.player_inventory?.armor?.push(...items);
}
