import { appendToArmorInventory, countGameHandlers, createMarketSlots } from "../../src/game/market";

describe("market", () => {
    const page = unsafeWindow as unknown as Record<string, unknown>;
    const scriptJQuery = page.jQuery;

    afterEach(() => {
        page.jQuery = scriptJQuery;
        delete page.shop;
        delete page.player_inventory;
    });

    describe("countGameHandlers", () => {
        const element = document.createElement("div");

        it("counts the handlers of the event", () => {
            page.jQuery = { _data: () => ({ scroll: [{}, {}] }) };

            expect(countGameHandlers(element, "scroll")).toBe(2);
        });

        it("asks the game's jQuery for the events of the element", () => {
            const calls: unknown[][] = [];
            const gameJQuery = {
                _data(this: unknown, ...args: unknown[]) {
                    calls.push([this, ...args]);
                    return undefined;
                },
            };
            page.jQuery = gameJQuery;

            countGameHandlers(element, "scroll");

            expect(calls).toEqual([[gameJQuery, element, "events"]]);
        });

        it.each([
            ["no events", undefined],
            ["no handler of that event", { click: [{}] }],
        ])("gives 0 with %s", (_case, events) => {
            page.jQuery = { _data: () => events };

            expect(countGameHandlers(element, "scroll")).toBe(0);
        });

        it.each([
            ["no jQuery", undefined],
            ["a jQuery without _data", {}],
        ])("gives null with %s", (_case, gameJQuery) => {
            page.jQuery = gameJQuery;

            expect(countGameHandlers(element, "scroll")).toBeNull();
        });
    });

    describe("createMarketSlots", () => {
        it.each([
            ["no shop", undefined],
            ["a shop without the class", {}],
        ])("gives null with %s", (_case, shop) => {
            page.shop = shop;

            expect(createMarketSlots()).toBeNull();
        });

        it("builds slots on an instance of the class", () => {
            page.shop = {
                MarketSlots: class {
                    private prefix = "slot-";
                    buildItemHtml(item: unknown): string {
                        return this.prefix + String(item);
                    }
                },
            };

            expect(createMarketSlots()!.buildItemHtml(3)).toBe("slot-3");
        });
    });

    describe("appendToArmorInventory", () => {
        it("adds the items to the armor list of the page", () => {
            const armor = [1];
            page.player_inventory = { armor };

            appendToArmorInventory([2, 3]);

            expect(armor).toEqual([1, 2, 3]);
        });

        it.each([
            ["no player_inventory", undefined],
            ["no armor list", {}],
        ])("does nothing with %s", (_case, inventory) => {
            page.player_inventory = inventory;

            appendToArmorInventory([2]);

            expect(page.player_inventory).toStrictEqual(inventory);
        });
    });
});
