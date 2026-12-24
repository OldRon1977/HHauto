// market.ts
//
// The market page's own objects: the handlers the game bound with its jQuery,
// its slot builder and its armor inventory. These call into the game or change
// its data, so they are not among the plain readers of pageData.ts.
//
// Used by: Shop.ts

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
