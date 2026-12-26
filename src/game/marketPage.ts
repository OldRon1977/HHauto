// marketPage.ts -- the market page (shop.html): the shelves of the merchant,
// the inventory of the player and the countdown to the next offer.

import { safeJsonParse } from "../core/json";
import type { MarketItem } from "./market";
import { convertTimeToInt } from "./timerText";

/** A booster of the inventory; only the fields the script reads. */
export interface OwnedBoosterSlot {
    quantity: number;
    item: { identifier: string; id_item?: string | number; name: string; rarity: string };
}

/** A gift or a book of the inventory. */
interface ValueStackSlot {
    quantity: number;
    item: { value: number };
}

// The data-d of the slots; a slot without a readable one is left out.
function readSlots<T>(selector: string): T[] {
    return $(selector).toArray().flatMap((slot) => {
        const data = slot.dataset.d ? safeJsonParse<T | null>(slot.dataset.d, null) : null;
        return data ? [data] : [];
    });
}

export function readMerchantShelves(): [armor: unknown[], boosters: MarketItem[], gifts: MarketItem[], books: MarketItem[]] {
    const read = <T>(type: string) => readSlots<T>(`#shops div.${type}.merchant-inventory-item .slot`);
    return [read<unknown>("armor"), read<MarketItem>("booster"), read<MarketItem>("gift"), read<MarketItem>("potion")];
}

/** What all owned items of the shelf give together; "potion" are the books. */
export function readOwnedValue(shelf: "gift" | "potion"): number {
    return readSlots<ValueStackSlot>(`#shops div.${shelf}.player-inventory-content .slot`)
        .reduce((sum, { quantity, item }) => sum + quantity * item.value, 0);
}

export function readOwnedBoosters(): OwnedBoosterSlot[] {
    return readSlots<OwnedBoosterSlot>('#shops div.booster.player-inventory-content .slot');
}

/** The filled slots of the player's armor inventory. */
export function findArmorSlots(): JQuery<HTMLElement> {
    return $('#player-inventory.armor .slot:not(.empty)');
}

/** The armor slots the player has selected. */
export function findSelectedArmorSlots(): JQuery<HTMLElement> {
    return $('#player-inventory.armor .slot.selected');
}

/** The armor slots the script has marked as locked (sellLocks.ts). */
export function findLockedArmorSlots(): JQuery<HTMLElement> {
    return $('#player-inventory.armor .slot[menuSellLocked]');
}

/** 0 without a countdown. */
export function readSecondsToNextOffer(): number {
    const text = $('.shop div.shop_count span[rel="expires"]').first().text();
    return text.length > 0 ? convertTimeToInt(text) : 0;
}
