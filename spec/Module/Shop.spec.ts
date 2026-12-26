import { Shop } from "../../src/Module/Shop";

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
