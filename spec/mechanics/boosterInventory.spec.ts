import { findBoosterItem, isBoosterInventoryKnown, isBoosterOwned } from "../../src/mechanics/boosterInventory";

const store = (name: string, value: unknown) => sessionStorage.setItem(`HHAuto_Temp_${name}`, JSON.stringify(value));

const OWNED_B3 = { id_item: "318", identifier: "B3", name: "Chlorella", rarity: "legendary" };
const SOLD_B3 = { id_item: "28", identifier: "B3", name: "Chlorella", rarity: "common" };
const SOLD_B1 = { id_item: "7", identifier: "B1", name: "Ginseng root", rarity: "legendary" };

beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

it.each([
    { title: "nothing is stored", stored: {}, isKnown: false },
    { title: "only the counts are", stored: { haveBooster: {} }, isKnown: false },
    { title: "only the items are", stored: { boosterIdMap: {} }, isKnown: false },
    { title: "both are, although the player owns none", stored: { haveBooster: {}, boosterIdMap: {} }, isKnown: true },
])("The inventory is known: $isKnown when $title", ({ stored, isKnown }) => {
    Object.entries(stored).forEach(([name, value]) => store(name, value));
    expect(isBoosterInventoryKnown()).toBe(isKnown);
});

describe("isBoosterOwned", () => {
    it("is false while nothing is stored", () => {
        expect(isBoosterOwned("MB1")).toBe(false);
    });

    it("goes by the count", () => {
        store("haveBooster", { B1: 0, MB1: 1 });
        expect(["B1", "MB1", "XX"].map(isBoosterOwned)).toEqual([false, true, false]);
    });

    it("is not confused by a count that cannot be read", () => {
        store("haveBooster", { B1: null, MB1: 1 });
        expect(["B1", "MB1"].map(isBoosterOwned)).toEqual([false, true]);
    });
});

describe("findBoosterItem", () => {
    it("finds nothing without market data", () => {
        expect(findBoosterItem("B1")).toBeUndefined();
    });

    // An equip with the id of the shop's item was never answered.
    it("finds the player's own item before the shop's one of the same name", () => {
        store("boosterIdMap", { B3: OWNED_B3 });
        store("storeContents", [[], [{ item: SOLD_B3 }], [], []]);
        expect(findBoosterItem("B3")).toEqual(OWNED_B3);
    });

    it("finds the shop's item when the player owns none", () => {
        store("boosterIdMap", { B3: OWNED_B3 });
        store("storeContents", [[], [{ item: SOLD_B3 }, { item: SOLD_B1 }], [], []]);
        expect(findBoosterItem("B1")).toEqual(SOLD_B1);
    });

    it("takes the id beside the shop's item when the item has none", () => {
        store("storeContents", [[], [{ id_item: 9, item: { identifier: "B1", name: "Ginseng root", rarity: "legendary" } }]]);
        expect(findBoosterItem("B1")?.id_item).toBe(9);
    });

    it("reads the id an older version stored alone", () => {
        store("boosterIdMap", { B1: "316" });
        expect(findBoosterItem("B1")).toMatchObject({ id_item: "316", identifier: "B1" });
    });
});
