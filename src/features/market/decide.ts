// decide.ts -- what to buy next from the offer of the market.

import type { MarketItem } from "../../game/market";
import type { BuyListEntry } from "./buyList";

/** 0 in an amount field means no limit. */
export const limitOf = (amount: number): number => amount === 0 ? Infinity : amount;

/**
 * The position of the booster to buy, or -1. The list decides who comes first,
 * within one booster the last one of the shelf. Kobans buy legendary and mythic
 * boosters only.
 */
export function chooseBooster(shelf: MarketItem[], buyList: BuyListEntry[],
    owned: Record<string, unknown>, spendableKobans: number): number {
    for (const { code, max } of buyList) {
        const isWanted = Number(owned[code] ?? 0) < limitOf(max);
        if (!isWanted) continue;
        const position = shelf.findLastIndex(({ price_buy, item }) => item.identifier === code
            && item.currency === "hc"
            && (item.rarity === "legendary" || item.rarity === "mythic")
            && spendableKobans >= Number(price_buy));
        if (position !== -1) return position;
    }
    return -1;
}

export type ShelfPurchase = { kind: "all"; price: number } | { kind: "one"; position: number } | undefined;

/** "sc" is the soft currency, money; "hc" are kobans. */
export const costsMoney = (entry: MarketItem): boolean => entry.item.currency === "sc";

/**
 * Everything on the shelf that costs money, when the money covers all of it.
 * Otherwise the last item it covers.
 */
export function chooseShelfPurchase(shelf: MarketItem[], money: number,
    reserve: { forAll: number; forOne: number }): ShelfPurchase {
    const price = shelf.filter(costsMoney).reduce((sum, entry) => sum + Number(entry.price_buy), 0);
    if (price > 0 && money >= reserve.forAll + price) return { kind: "all", price };
    const position = shelf.findLastIndex((entry) => costsMoney(entry)
        && money >= reserve.forOne + Number(entry.price_buy));
    return position === -1 ? undefined : { kind: "one", position };
}
