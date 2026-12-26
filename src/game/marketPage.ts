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

/**
 * Items the amount to load is compared with. The market sends every
 * mythic item with the page (hundreds on an old account) and pages only
 * the others, 100 at a time; mythics are never sold here, so counting
 * them would end the loading before it starts. Locked items count: the
 * amount is the size of the inventory to load, not what is left to sell.
 */
export function countPagedArmorSlots(): number {
    return $('#player-inventory.armor .slot:not(.empty):not(.mythic)').length;
}

/** Brings the armor list to its end, where the market's scroll handler loads the next page. */
export function scrollArmorListToEnd(): void {
    const scroll = $("#player-inventory.armor")[0];
    // The market loads the next page from its own scroll handler,
    // and only when the list is scrolled to the bottom. Setting
    // scrollTop fires that event only when the value changes: a list
    // too short to scroll -- few items left after a sale, or the
    // locked ones masked -- or one already at the bottom gets no
    // event, and loading stopped there. Then the event is sent here;
    // when scrollTop does change, the browser sends it, and sending it
    // as well would load the same page twice.
    const bottom = scroll.scrollHeight-scroll.offsetHeight;
    if (Math.round(scroll.scrollTop) === Math.round(bottom))
    {
        $(scroll).trigger('scroll');
    }
    else
    {
        scroll.scrollTop = bottom;
    }
}

export function scrollArmorListToTop(): void {
    $("#player-inventory.armor")[0].scrollTop = 0;
}

/** The armor slots the player has selected. */
export function findSelectedArmorSlots(): JQuery<HTMLElement> {
    return $('#player-inventory.armor .slot.selected');
}

/** The armor slots the script has marked as locked (sellLocks.ts). */
export function findLockedArmorSlots(): JQuery<HTMLElement> {
    return $('#player-inventory.armor .slot[menuSellLocked]');
}

/** The type of the open tab of the market, null without an open one. */
export function readOpenTab(): string | null {
    return $('section #shops #tabs-switcher .market-menu-switch-tab.active').attr("type") ?? null;
}

/** The armor inventory of the player; empty while another inventory is shown. */
export function findArmorList(): JQuery<HTMLElement> {
    return $('#player-inventory.armor');
}

export function scrollInventoryToTop(): void {
    $('#player-inventory').animate({scrollTop: 0});
}

/** Sells the selected item with the button of the open tab. */
export function clickSell(): void {
    $('#shops .menu-switch-tab-content.active button.green_text_button[rel=sell]').click();
}

/** The class the page shows next to the equipped items. */
export function readShownClass(): string | undefined {
    return $('#equiped > div.icon.class_change_btn').attr('carac');
}

/** 0 without a countdown. */
export function readSecondsToNextOffer(): number {
    const text = $('.shop div.shop_count span[rel="expires"]').first().text();
    return text.length > 0 ? convertTimeToInt(text) : 0;
}
