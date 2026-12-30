import { chooseBooster, chooseShelfPurchase, costsMoney, limitOf } from "../../../src/features/market/decide";
import type { BuyListEntry } from "../../../src/features/market/buyList";
import type { MarketItem } from "../../../src/game/market";

/** A booster on the shelf; unless a test says otherwise a legendary B1 for 100 kobans. */
function booster(changes: Partial<MarketItem["item"]> = {}, price: string | number = 100): MarketItem {
    return {
        index: 0,
        id_item: 1,
        price_buy: price,
        item: { currency: "hc", identifier: "B1", rarity: "legendary", ...changes },
    };
}

/** An item on the shelf; unless a test says otherwise it costs money. */
function article(price: string | number, currency = "sc"): MarketItem {
    return { index: 0, id_item: 1, price_buy: price, item: { currency } };
}

/** The position to buy; unless a test says otherwise one B1 is listed, none is owned and 1000 kobans are spare. */
function choose(shelf: MarketItem[], changes: {
    buyList?: BuyListEntry[];
    owned?: Record<string, unknown>;
    kobans?: number;
} = {}) {
    const { buyList, owned, kobans } = { buyList: [{ code: "B1", max: 10 }], owned: {}, kobans: 1000, ...changes };
    return chooseBooster(shelf, buyList, owned, kobans);
}

/** The purchase; unless a test says otherwise 50 stays back for all and 20 for one. */
function purchase(shelf: MarketItem[], money: number, changes: Partial<{ forAll: number; forOne: number }> = {}) {
    return chooseShelfPurchase(shelf, money, { forAll: 50, forOne: 20, ...changes });
}

describe("limitOf", () => {
    it("reads 0 as no limit", () => {
        expect(limitOf(0)).toBe(Infinity);
    });

    it("keeps every other amount", () => {
        expect(limitOf(1)).toBe(1);
        expect(limitOf(25)).toBe(25);
    });
});

describe("chooseBooster", () => {
    it("finds a wanted booster, also at the first position", () => {
        expect(choose([booster()])).toBe(0);
        expect(choose([booster({ identifier: "B2" }), booster()])).toBe(1);
    });

    it("finds nothing without a matching booster, an entry of the list or an item on the shelf", () => {
        expect(choose([booster({ identifier: "B2" })])).toBe(-1);
        expect(choose([booster()], { buyList: [] })).toBe(-1);
        expect(choose([])).toBe(-1);
    });

    it("follows the order of the list, not that of the shelf", () => {
        const shelf = [booster({ identifier: "B2" }), booster({ identifier: "B1" })];
        expect(choose(shelf, { buyList: [{ code: "B1", max: 10 }, { code: "B2", max: 10 }] })).toBe(1);
        expect(choose(shelf, { buyList: [{ code: "B2", max: 10 }, { code: "B1", max: 10 }] })).toBe(0);
    });

    it("goes on with the next of the list when the first cannot be bought", () => {
        const buyList = [{ code: "B1", max: 10 }, { code: "B2", max: 10 }];
        expect(choose([booster({ identifier: "B2" })], { buyList })).toBe(0);
        expect(choose([booster({}, 2000), booster({ identifier: "B2" })], { buyList })).toBe(1);
    });

    it("goes on with the next of the list when the first is not wanted", () => {
        const shelf = [booster({ identifier: "B1" }), booster({ identifier: "B2" })];
        const buyList = [{ code: "B1", max: 3 }, { code: "B2", max: 10 }];
        expect(choose(shelf, { buyList, owned: { B1: 3 } })).toBe(1);
    });

    it("takes the last one of the shelf within one booster", () => {
        expect(choose([booster(), booster(), booster({ identifier: "B2" })])).toBe(1);
    });

    it("wants a booster only while fewer than the limit are owned", () => {
        const buyList = [{ code: "B1", max: 10 }];
        expect(choose([booster()], { buyList, owned: { B1: 9 } })).toBe(0);
        expect(choose([booster()], { buyList, owned: { B1: 10 } })).toBe(-1);
        expect(choose([booster()], { buyList, owned: { B1: 11 } })).toBe(-1);
    });

    it("reads an owned amount written as text as a number", () => {
        expect(choose([booster()], { owned: { B1: "9" } })).toBe(0);
        expect(choose([booster()], { owned: { B1: "10" } })).toBe(-1);
    });

    it("counts a booster without an entry as none owned", () => {
        expect(choose([booster()], { buyList: [{ code: "B1", max: 1 }], owned: {} })).toBe(0);
        expect(choose([booster()], { buyList: [{ code: "B1", max: 1 }], owned: { B2: 5 } })).toBe(0);
    });

    it("always wants a booster without a limit", () => {
        expect(choose([booster()], { buyList: [{ code: "B1", max: 0 }], owned: { B1: 5000 } })).toBe(0);
    });

    it("pays kobans only", () => {
        expect(choose([booster({ currency: "sc" })])).toBe(-1);
    });

    it("buys legendary and mythic boosters only", () => {
        expect(choose([booster({ rarity: "legendary" })])).toBe(0);
        expect(choose([booster({ rarity: "mythic" })])).toBe(0);
        expect(choose([booster({ rarity: "epic" })])).toBe(-1);
        expect(choose([booster({ rarity: undefined })])).toBe(-1);
    });

    it("buys only with enough kobans, the exact price being enough", () => {
        expect(choose([booster({}, 100)], { kobans: 101 })).toBe(0);
        expect(choose([booster({}, 100)], { kobans: 100 })).toBe(0);
        expect(choose([booster({}, 100)], { kobans: 99 })).toBe(-1);
    });

    it("reads a price written as text as a number", () => {
        expect(choose([booster({}, "100")], { kobans: 100 })).toBe(0);
        expect(choose([booster({}, "100")], { kobans: 99 })).toBe(-1);
    });
});

describe("costsMoney", () => {
    it("tells money from kobans", () => {
        expect(costsMoney(article(10, "sc"))).toBe(true);
        expect(costsMoney(article(10, "hc"))).toBe(false);
    });
});

describe("chooseShelfPurchase", () => {
    it("takes everything when the money covers the sum and what stays back for all", () => {
        const shelf = [article(100), article(200)];
        expect(purchase(shelf, 351)).toEqual({ kind: "all", price: 300 });
        expect(purchase(shelf, 350)).toEqual({ kind: "all", price: 300 });
        expect(purchase(shelf, 349)).toEqual({ kind: "one", position: 1 });
    });

    it("takes everything also when the sum is as small as 1", () => {
        expect(purchase([article(1)], 1000)).toEqual({ kind: "all", price: 1 });
    });

    it("leaves the items for kobans out of the sum", () => {
        expect(purchase([article(100), article(500, "hc")], 150)).toEqual({ kind: "all", price: 100 });
    });

    it("adds up prices written as text as numbers", () => {
        expect(purchase([article("100"), article("200")], 1000)).toEqual({ kind: "all", price: 300 });
    });

    it("takes the last item the money covers, the exact amount being enough", () => {
        const shelf = [article(100), article(200), article(900)];
        expect(purchase(shelf, 221)).toEqual({ kind: "one", position: 1 });
        expect(purchase(shelf, 220)).toEqual({ kind: "one", position: 1 });
        expect(purchase(shelf, 219)).toEqual({ kind: "one", position: 0 });
    });

    it("takes nothing when the money is one short of the cheapest item", () => {
        expect(purchase([article(100)], 120)).toEqual({ kind: "one", position: 0 });
        expect(purchase([article(100)], 119)).toBeUndefined();
    });

    it("reads a price written as text as a number for one item", () => {
        expect(purchase([article("100"), article(900)], 120)).toEqual({ kind: "one", position: 0 });
    });

    it("keeps the two amounts that stay back apart", () => {
        const shelf = [article(100)];
        expect(purchase(shelf, 130, { forAll: 30, forOne: 500 })).toEqual({ kind: "all", price: 100 });
        expect(purchase(shelf, 130, { forAll: 500, forOne: 30 })).toEqual({ kind: "one", position: 0 });
    });

    it("never takes an item for kobans", () => {
        expect(purchase([article(100), article(10, "hc")], 120)).toEqual({ kind: "one", position: 0 });
    });

    it("takes nothing from an empty shelf or one without items for money, however much money there is", () => {
        expect(purchase([], 1000000)).toBeUndefined();
        expect(purchase([article(100, "hc")], 1000000)).toBeUndefined();
    });
});
