import { Shop } from "../../src/Module/Shop";
import { ConfigHelper } from "../../src/Helper/ConfigHelper";
import { HHStoredVarPrefixKey } from "../../src/config/HHStoredVars";
import { TK } from "../../src/config/StorageKeys";
import { getStoredValue, getStoredJSON } from "../../src/core/storage/storage";
import { getSecondsLeft } from "../../src/core/timers/timers";
import { gotoPage } from "../../src/Service/PageNavigationService";
import { MockHelper } from "../testHelpers/MockHelpers";

// PageNavigationService is mocked so updateShop's navigation branches do not
// touch window.location. All four commonly-used exports are stubbed because
// transitive importers (HeroHelper, Booster) reference them at call time.
jest.mock("../../src/Service/PageNavigationService", () => ({
    gotoPage: jest.fn().mockReturnValue(true),
    safeReload: jest.fn(),
    safeNavigateHref: jest.fn(),
    addNutakuSession: jest.fn((x: unknown) => x),
}));

const gotoPageMock = gotoPage as jest.Mock;

describe("Shop.updateShop", function () {

    const SHOP_PAGE = ConfigHelper.getHHScriptVars("pagesIDShop");
    const HOME_PAGE = ConfigHelper.getHHScriptVars("pagesIDHome");

    // Build the #shops scrape DOM. Each merchant/player section nests a
    // .slot[data-d=...] exactly like the live market markup updateShop reads.
    function shopBody(opts: {
        armor?: string[];
        booster?: string[];
        gift?: string[];
        potion?: string[];
        playerGift?: string[];
        playerPotion?: string[];
        playerBooster?: string[];
        frozen?: string;
    }) {
        const slots = (cls: string, items: string[] | undefined) =>
            (items ?? [])
                .map((d) => `<div class="${cls}"><div class="slot" data-d='${d}'></div></div>`)
                .join("");
        const frozen = opts.frozen
            ? `<div class="shop"><div class="shop_count"><span rel="expires">${opts.frozen}</span></div></div>`
            : "";
        return (
            `<div id="shops">` +
            slots("armor merchant-inventory-item", opts.armor) +
            slots("booster merchant-inventory-item", opts.booster) +
            slots("gift merchant-inventory-item", opts.gift) +
            slots("potion merchant-inventory-item", opts.potion) +
            slots("gift player-inventory-content", opts.playerGift) +
            slots("potion player-inventory-content", opts.playerPotion) +
            slots("booster player-inventory-content", opts.playerBooster) +
            `</div>` + frozen
        );
    }

    function renderShop(pageId: string, body = "") {
        document.body.innerHTML = `<!DOCTYPE html><div id="hh_hentai" page="${pageId}">${body}</div>`;
    }

    beforeEach(() => {
        // Set the hentaiheroes domain so ConfigHelper resolves gameID to the
        // real root id ("hh_hentai") that getPage() reads the page attr from.
        MockHelper.mockDomain("www.hentaiheroes.com");
        gotoPageMock.mockClear();
        unsafeWindow.shared!.Hero = { infos: { level: 321 } } as any;
    });

    afterEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        document.body.innerHTML = "";
    });

    describe("off the market page", function () {
        it("navigates to the market and returns true without scraping", function () {
            renderShop(HOME_PAGE);
            const result = Shop.updateShop();
            expect(result).toBe(true);
            expect(gotoPageMock).toHaveBeenCalledWith(SHOP_PAGE);
            // No cache write happened.
            expect(getStoredValue(HHStoredVarPrefixKey + TK.haveAff)).toBeFalsy();
        });
    });

    describe("on the market page", function () {
        it("returns false and counts affection and experience from player inventory", function () {
            renderShop(
                SHOP_PAGE,
                shopBody({
                    playerGift: ['{"quantity":2,"item":{"value":5}}', '{"quantity":1,"item":{"value":10}}'],
                    playerPotion: ['{"quantity":3,"item":{"value":4}}'],
                })
            );
            const result = Shop.updateShop();
            expect(result).toBe(false);
            // 2*5 + 1*10 = 20 affection, 3*4 = 12 experience.
            expect(Number(getStoredValue(HHStoredVarPrefixKey + TK.haveAff))).toBe(20);
            expect(Number(getStoredValue(HHStoredVarPrefixKey + TK.haveExp))).toBe(12);
        });

        it("builds the booster inventory map and id map", function () {
            renderShop(
                SHOP_PAGE,
                shopBody({
                    playerBooster: [
                        '{"quantity":3,"item":{"identifier":"booster_a","id_item":316,"name":"Sandalwood","rarity":"legendary"}}',
                        '{"quantity":1,"item":{"identifier":"booster_b","id_item":317,"name":"Cordyceps","rarity":"mythic"}}',
                    ],
                })
            );
            Shop.updateShop();
            const haveBooster = getStoredJSON(HHStoredVarPrefixKey + TK.haveBooster, {});
            expect(haveBooster).toEqual({ booster_a: 3, booster_b: 1 });
            const idMap = getStoredJSON(HHStoredVarPrefixKey + TK.boosterIdMap, {}) as Record<string, any>;
            // id_item is coerced to a string on write.
            expect(idMap.booster_a).toEqual({
                id_item: "316",
                identifier: "booster_a",
                name: "Sandalwood",
                rarity: "legendary",
            });
            expect(idMap.booster_b.id_item).toBe("317");
        });

        it("stores the four merchant assortment buckets under storeContents", function () {
            renderShop(
                SHOP_PAGE,
                shopBody({
                    armor: ['{"id_item":1}', '{"id_item":2}'],
                    booster: ['{"id_item":3}'],
                    gift: ['{"id_item":4}'],
                    potion: ['{"id_item":5}'],
                })
            );
            Shop.updateShop();
            const contents = getStoredJSON(HHStoredVarPrefixKey + TK.storeContents, []);
            expect(contents).toHaveLength(4);
            expect(contents[0]).toEqual([{ id_item: 1 }, { id_item: 2 }]);
            expect(contents[1]).toEqual([{ id_item: 3 }]);
            expect(contents[2]).toEqual([{ id_item: 4 }]);
            expect(contents[3]).toEqual([{ id_item: 5 }]);
        });

        it("records the hero level under charLevel", function () {
            renderShop(SHOP_PAGE, shopBody({}));
            Shop.updateShop();
            expect(Number(getStoredValue(HHStoredVarPrefixKey + TK.charLevel))).toBe(321);
        });

        it("sets the nextShopTime timer", function () {
            renderShop(SHOP_PAGE, shopBody({}));
            Shop.updateShop();
            // Default branch (no frozen timer) seeds a positive cool-down.
            expect(getSecondsLeft("nextShopTime")).toBeGreaterThan(0);
        });

        it("skips slots with malformed data-d without throwing", function () {
            renderShop(
                SHOP_PAGE,
                shopBody({
                    playerGift: ['{not valid json', '{"quantity":2,"item":{"value":5}}'],
                })
            );
            let result: boolean | undefined;
            expect(() => {
                result = Shop.updateShop();
            }).not.toThrow();
            expect(result).toBe(false);
            // Only the valid slot contributes (2*5 = 10); the malformed one is dropped.
            expect(Number(getStoredValue(HHStoredVarPrefixKey + TK.haveAff))).toBe(10);
        });

        it("does not navigate home when LastPageCalled is unset", function () {
            renderShop(SHOP_PAGE, shopBody({}));
            Shop.updateShop();
            expect(gotoPageMock).not.toHaveBeenCalled();
        });
    });
});
describe("Shop.isTimeToCheckShop", function () {
    afterEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    it("is false when no market consumer is enabled", function () {
        expect(Shop.isTimeToCheckShop()).toBe(false);
    });

    it("is true when only autoBuyBoosters is enabled", function () {
        // autoBuyBoosters is koban-gated: getStoredValue resolves it to
        // "false" unless the spendKobans0 master switch is on.
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_spendKobans0", "true");
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_autoBuyBoosters", "true");
        expect(Shop.isTimeToCheckShop()).toBe(true);
    });

    it("stays false when autoBuyBoosters is on but kobans may not be spent", function () {
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_autoBuyBoosters", "true");
        expect(Shop.isTimeToCheckShop()).toBe(false);
    });

    it("stays false when autoBuyBoosters is on but the filter is empty", function () {
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_spendKobans0", "true");
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_autoBuyBoosters", "true");
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_autoBuyBoostersFilter", "");
        expect(Shop.isTimeToCheckShop()).toBe(false);
    });

    it("is true when only updateMarket is enabled", function () {
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_updateMarket", "true");
        expect(Shop.isTimeToCheckShop()).toBe(true);
    });
});

// Shop sell-menu filter builders: the seven tests that stood here compared
// a built selector string against a copy of itself. Whether
// #player-inventory.armor .slot[data-d*='"name_add":"5"'] matches anything --
// and on which of the two equipment trees shop.html renders -- is a claim
// about the page, checked in scripts/live-check (spec triage 2026-08).

// The filter checked against the data-d form measured on 2026-09-11 (65
// armour slots): name_add and subtype are numbers, always followed by a comma;
// rarity is a quoted string. The quoted form the builder used before matched
// nothing, and a number without the comma lets 1 match 10 to 16.
describe("Shop sell filter against the measured data-d", function () {
    const slot = (nameAdd: number, subtype: number, rarity: string) =>
        `<div class="slot" data-d='{"id_member_armor":1,"item":{"name_add":${nameAdd},"rarity":"${rarity}","type":"armor"},"skin":{"subtype":${subtype},"wearer":"hero"}}'></div>`;
    const build = (c: string, t: string, r: string) =>
        $((Shop as unknown as { buildSlotFilter: (c: string, t: string, r: string, l: string) => string })
            .buildSlotFilter(c, t, r, 'not_locked'));

    beforeEach(() => {
        document.body.innerHTML = '<div id="player-inventory" class="armor">'
            + slot(1, 6, 'legendary') + slot(16, 6, 'legendary') + slot(11, 2, 'epic') + '</div>';
    });

    it("matches a stat by its number and not the numbers that start with it", function () {
        expect(build('1', '*', '*').length).toBe(1);
        expect(build('16', '*', '*').length).toBe(1);
    });

    it("matches a slot type", function () {
        expect(build('*', '6', '*').length).toBe(2);
        expect(build('*', '2', '*').length).toBe(1);
    });

    it("selects the mythic row by rarity, not by a stat", function () {
        $('#player-inventory').append(slot(5, 3, 'mythic'));
        expect(build('mythic', '*', '*').length).toBe(1);
        expect(build('mythic', '3', '*').length).toBe(1);
        expect(build('mythic', '6', '*').length).toBe(0);
    });

    it("combines stat, type and rarity", function () {
        expect(build('16', '6', 'legendary').length).toBe(1);
        expect(build('1', '2', '*').length).toBe(0);
    });
});

describe("Shop sell dialog loading (#1966)", function () {
    const w = unsafeWindow as unknown as Record<string, any>;
    const saved: Record<string, unknown> = {};
    const KEYS = ["jQuery", "shop", "shared", "player_inventory"];

    beforeEach(() => {
        KEYS.forEach(k => { saved[k] = w[k]; });
        document.body.innerHTML = '<div id="player-inventory-armor"></div><div id="player-inventory" class="armor">'
            + '<div class="slot mythic"></div>'.repeat(5) + '<div class="slot rare" menuSellLocked></div><div class="slot epic"></div>'
            + '<div class="slot-container empty"><div class="slot empty"></div></div></div>';
    });
    afterEach(() => {
        KEYS.forEach(k => { w[k] = saved[k]; });
        document.body.innerHTML = '';
    });

    it("counts locked items but neither mythic nor empty slots", function () {
        expect(Shop.countLoadedItems()).toBe(2);
    });

    it("sees whether the market has a scroll handler of its own", function () {
        w.jQuery = $;
        expect(Shop.marketLoadsOnScroll()).toBe(false);
        $('#player-inventory.armor').on('scroll', () => undefined);
        expect(Shop.marketLoadsOnScroll()).toBe(true);
        w.jQuery = undefined;
        expect(Shop.marketLoadsOnScroll()).toBe(true);
    });

    it("appends the requested page to both lists and moves the cursor", function () {
        const ajax = jest.fn((_p: unknown, done: (d: unknown) => void) => done({ success: true, items: [{ id_member_armor: 8 }, { id_member_armor: 7 }] }));
        w.shared = { general: { hh_ajax: ajax } };
        w.shop = { MarketSlots: class { buildItemHtml(i: any) { return `<div class="slot-container"><div class="slot epic" data-id="${i.id_member_armor}"></div></div>`; } } };
        w.player_inventory = { armor: [{ id_member_armor: 9 }] };
        const onPage = jest.fn();
        Shop.requestArmorPage("9", onPage);
        expect(ajax.mock.calls[0][0]).toEqual({ action: "market_get_armor", id_member_armor: "9" });
        expect(onPage).toHaveBeenCalledWith("7");
        expect($('#player-inventory.armor [data-id]').length).toBe(2);
        expect($('#player-inventory-armor [data-id]').length).toBe(2);
        expect($('#player-inventory.armor .empty').length).toBe(0);
        expect(w.player_inventory.armor.length).toBe(3);
        expect(Shop.countLoadedItems()).toBe(4);
    });

    it("leaves the lists and the cursor alone at the end of the inventory", function () {
        w.shared = { general: { hh_ajax: (_p: unknown, done: (d: unknown) => void) => done({ success: true, items: [] }) } };
        w.shop = { MarketSlots: class { buildItemHtml() { return ''; } } };
        const onPage = jest.fn();
        Shop.requestArmorPage("9", onPage);
        expect(onPage).not.toHaveBeenCalled();
        expect(Shop.countLoadedItems()).toBe(2);
    });
});
