import { Shop } from "../../src/Module/Shop";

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
