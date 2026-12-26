// boosterInventory.ts -- the boosters the player owns and those the shop sells,
// as the market page last showed them.
//
// Module/Shop.ts writes the three values on the market page, features/market
// updates two of them after a purchase.
// config/HHStoredVars.ts loads this file, so that they are registered.
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { isRecord, jsonType } from "../core/state/stateTypes";
import type { MarketItem } from "../game/market";

/** Identifier of the Sandalwood perfume, more girl shards per fight. */
export const SANDALWOOD = "MB1";

export interface BoosterItem {
    id_item: string | number;
    identifier: string;
    name: string;
    rarity: string;
}
type ShopEntry = { id_item?: string | number, item?: Partial<BoosterItem> } | null;

const recordType = jsonType(isRecord);

/** How many the player owns, by identifier. */
export const ownedCounts = defineState({ key: "Temp_haveBooster", kind: "cache", type: recordType });
/** The items the player owns, by identifier. */
export const ownedItems = defineState({ key: "Temp_boosterIdMap", kind: "cache", type: recordType });

/** The shelves of the shop. Only the list itself is checked when it is read. */
export type ShopOffer = [armor: unknown[], boosters: MarketItem[], gifts: MarketItem[], books: MarketItem[]];
/** What the shop sells. */
export const shopOffer = defineState({
    key: "Temp_storeContents", kind: "cache",
    type: jsonType((value): value is ShopOffer => Array.isArray(value)),
});

/** False until the market page has been read. */
export function isBoosterInventoryKnown(): boolean {
    return ownedCounts.read() !== undefined && ownedItems.read() !== undefined;
}

export function isBoosterOwned(identifier: string): boolean {
    return Number(ownedCounts.read()?.[identifier]) > 0;
}

/**
 * The item behind an identifier ("B1", "MB1"), undefined while neither the
 * inventory nor the shop names one.
 *
 * The inventory comes first, because an identifier does not name one item.
 * Measured: the player owned a legendary Chlorella (B3, id_item 318) while the
 * shop sold another one as B3 (id_item 28). An equip with the id of the shop
 * is never answered.
 */
export function findBoosterItem(identifier: string): BoosterItem | undefined {
    const owned = ownedItems.read()?.[identifier];
    // An older version stored the id alone.
    if (typeof owned === "string") return { id_item: owned, identifier, name: identifier, rarity: "legendary" };
    if (isRecord(owned) && owned.id_item) return owned as unknown as BoosterItem;

    const boosters = shopOffer.read()?.[1];
    const sold = Array.isArray(boosters)
        ? (boosters as ShopEntry[]).find((entry) => entry?.item?.identifier === identifier)
        : undefined;
    if (!sold) {
        logHHAuto(`No market data for booster "${identifier}". Visit the market first.`);
        return undefined;
    }
    return { ...sold.item, id_item: sold.item!.id_item || sold.id_item } as BoosterItem;
}
