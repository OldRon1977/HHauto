import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import type { RawArmor } from "../../testHelpers/ArmorData";
import { MockHelper } from "../../testHelpers/MockHelpers";

// "Mark Keepers", asked through the page handler: the stars on the market and
// the same stars in the material list of the upgrade pages. Which piece wins
// is in keep.spec.ts.
//
// The hero of these tests has class 3.

const KEEP_KEYS = "HHAuto_Temp_gearKeepKeys";
const STAR = 'url("https://hh2.hh-content.com/design/ic_star_orange.svg")';

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "player_inventory"];
const saved: Record<string, unknown> = {};

let tick: () => void;
let requests: unknown[];

function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "shop",
    };
    tick = () => { void handlePageSpecific(context); };
}

/** A mythic of the inventory; the skin is "K" and the id. */
const mythic = (id: number, subtype: number, level: number, [heroClass, classTarget]: [string, string], [theme, themeTarget]: [string | null, string]): RawArmor => ({
    id_member_armor: id, level, item: { rarity: "mythic" },
    skin: { identifier: `K${id}`, subtype, wearer: "hero", name: `Mythic ${id}` },
    caracs: { carac1: 1, carac2: 1, carac3: 1, endurance: 1, chance: 1 },
    resonance_bonuses: {
        class: { identifier: heroClass, resonance: classTarget, bonus: 1 },
        theme: { identifier: theme, resonance: themeTarget, bonus: 1 },
    },
});

const LEGENDARY: RawArmor = {
    id_member_armor: 206, level: 400, item: { rarity: "legendary" },
    skin: { identifier: "K206", subtype: 2, wearer: "hero", name: "Legendary" },
    caracs: { carac1: 1, carac2: 1, carac3: 1, endurance: 1, chance: 1 },
};

const INVENTORY = [
    // Body, sun: the own class wins.
    mythic(201, 2, 1, ["3", "ego"], ["sun", "chance"]),
    mythic(202, 2, 20, ["1", "damage"], ["sun", "defense"]),
    // Body, water: the only one.
    mythic(203, 2, 1, ["1", "damage"], ["water", "chance"]),
    // Flag, balanced: the higher level wins.
    mythic(204, 4, 1, ["3", "damage"], [null, "chance"]),
    mythic(205, 4, 20, ["3", "damage"], [null, "chance"]),
    LEGENDARY,
];
/** skin, slot, rarity, class and its target, theme and its target. */
const KEYS = ["K201_2_mythic_3_ego_sun_chance", "K203_2_mythic_1_damage_water_chance", "K205_4_mythic_3_damage_balanced_chance"];

function showMarket(inventory: unknown = INVENTORY) {
    MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
    MockHelper.mockPage("shop", `
        <div class="my-hero-switch-tab active" type="armor"></div>
        <div id="my-hero-equipement-tab-container"><div class="bottom-container"></div></div>
        <div id="player-inventory-armor">
            ${INVENTORY.map(({ id_member_armor }) => `<div class="slot" id_item="${id_member_armor}"></div>`).join("")}
            <div class="slot empty"></div>
        </div>`);
    game.player_inventory = { armor: inventory };
}

/** An item as the upgrade page has it: under id_item, without id_member_armor. */
function materialSlot({ id_member_armor, ...item }: RawArmor): JQuery<HTMLElement> {
    return $('<div class="slot"></div>').attr("data-d", JSON.stringify({ ...item, id_item: Number(id_member_armor) + 5000 }));
}

function showUpgradePage(page = "mythic-equipment-upgrade.html", items = INVENTORY) {
    MockHelper.mockDomain("www.hentaiheroes.com", page);
    document.body.innerHTML = '<div class="items-container"></div>';
    $(".items-container").append(items.map(materialSlot));
}

const markedItems = () => $("#player-inventory-armor .slot:has(.HHKeepMark)").toArray().map((slot) => slot.getAttribute("id_item"));
const markedSkins = () => $(".items-container .slot:has(.HHKeepMark)").toArray()
    .map((slot) => (JSON.parse(slot.dataset.d!) as RawArmor).skin.identifier);
const stars = () => $(".HHKeepMark");
const popupText = () => $("#HHAutoPopupGlobalContent").text().replace(/\s+/g, " ").trim();
const rows = () => $("#HHAutoPopupGlobalContent table tr").toArray().slice(1)
    .map((row) => $(row).find("td").toArray().map((cell) => $(cell).text()));
const readKeys = () => JSON.parse(localStorage.getItem(KEEP_KEYS) ?? "null") as unknown;
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");
const hero = () => (game.shared as { Hero: { infos: { class?: number } } }).Hero;

async function markKeepers() {
    tick();
    $("#HHGearMenu").trigger("click");
    $("[data-gear-action=keep]").trigger("click");
    await jest.advanceTimersByTimeAsync(1000);
}

const restoreLocation = MockHelper.snapshotLocation();

beforeAll(() => { loadPage(); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, "log").mockImplementation(() => {});
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_showMarketTools", "true");
    GAME_KEYS.forEach((key) => { saved[key] = game[key]; });
    requests = [];
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {} },
        general: { hh_ajax: (request: unknown, onAnswer: (data: unknown) => void) => {
            requests.push(request);
            onAnswer({ success: true, items: [] });
        } },
    };
    loadPage();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("click");
    GAME_KEYS.forEach((key) => { game[key] = saved[key]; });
    document.body.innerHTML = "";
    restoreLocation();
});

describe("On the market", () => {
    beforeEach(() => { showMarket(); });

    it("puts a star on one mythic per slot and element", async () => {
        await markKeepers();
        expect(markedItems()).toEqual(["201", "203", "205"]);
        expect(stars()).toHaveLength(3);
        expect(stars()[0].style.backgroundImage).toBe(STAR);
    });

    it("reports what is kept and what is free", async () => {
        await markKeepers();
        expect($("#HHAutoPopupGlobalTitle").text()).toBe("Mark Keepers");
        // Free are 202 and 204; the legendary does not count.
        expect(popupText()).toContain("Marked to keep: 3, free to use as material by hand: 2");
        expect(rows()).toEqual([["2", "sun", "1"], ["2", "water", "0"], ["4", "balanced", "1"]]);
        expect(readLog()).toContain("3 mythic(s) marked to keep, 2 free as material; 3 marker(s) drawn.");
        expect(readLog()).toContain("slot 2 sun: keeping 201, 1 free");
        expect(readLog()).not.toContain("slot 2 water");
    });

    it("stores the pieces by what a level-up does not change", async () => {
        await markKeepers();
        expect(readKeys()).toEqual(KEYS);
    });

    it("only reads the inventory", async () => {
        await markKeepers();
        expect(requests).toEqual([{ action: "market_get_armor", id_member_armor: 206 }]);
    });

    it("moves the stars when the choice changes", async () => {
        await markKeepers();
        game.player_inventory = { armor: [INVENTORY[1]] };
        await markKeepers();
        expect(markedItems()).toEqual(["202"]);
        expect(stars()).toHaveLength(1);
        expect(readKeys()).toEqual(["K202_2_mythic_1_damage_sun_defense"]);
    });

    it.each([
        ["the hero class", () => { delete hero().infos.class; }, "Could not read the hero class."],
        ["the inventory", () => { game.player_inventory = {}; }, "Could not read the inventory. Nothing was marked -- see the log."],
    ])("leaves the stored pieces alone without %s", async (_, prepare, message) => {
        localStorage.setItem(KEEP_KEYS, JSON.stringify(KEYS));
        prepare();
        await markKeepers();
        expect(popupText()).toBe(message);
        expect(readKeys()).toEqual(KEYS);
        expect(stars()).toHaveLength(0);
    });
});

describe("On the upgrade pages", () => {
    beforeEach(() => { localStorage.setItem(KEEP_KEYS, JSON.stringify(KEYS)); });

    it.each(["mythic-equipment-upgrade.html", "girl-equipment-upgrade.html"])("puts the stars back on %s", (page) => {
        showUpgradePage(page);
        tick();
        expect(markedSkins()).toEqual(["K201", "K203", "K205"]);
        expect(stars()[0].style.backgroundImage).toBe(STAR);
    });

    it("draws one star however often the handler runs", () => {
        showUpgradePage();
        tick();
        tick();
        expect(stars()).toHaveLength(3);
        expect(readLog().match(/3 piece\(s\) marked to keep/g)).toHaveLength(1);
    });

    it("adds its styles once per page load", () => {
        const savedAddStyle = window.GM_addStyle;
        const styles: string[] = [];
        window.GM_addStyle = ((css: string) => { styles.push(css); }) as unknown as typeof GM_addStyle;
        showUpgradePage();
        tick();
        tick();
        window.GM_addStyle = savedAddStyle;
        expect(styles.filter((css) => css.includes(".HHKeepMark"))).toHaveLength(1);
    });

    it("marks what the list loads later, without a tick", async () => {
        showUpgradePage(undefined, [INVENTORY[1]]);
        tick();
        expect(stars()).toHaveLength(0);
        $(".items-container").append(materialSlot(INVENTORY[0]));
        await jest.advanceTimersByTimeAsync(0);
        expect(markedSkins()).toEqual(["K201"]);
        expect(stars()).toHaveLength(1);
    });

    it("knows a piece after a level-up", () => {
        showUpgradePage(undefined, [{ ...INVENTORY[0], level: 20, caracs: { carac1: 9, carac2: 9, carac3: 9, endurance: 9, chance: 9 } }]);
        tick();
        expect(markedSkins()).toEqual(["K201"]);
    });

    it("skips the girls' pieces and what it cannot read", () => {
        const kept = INVENTORY[0];
        showUpgradePage(undefined, [{ ...kept, skin: { ...kept.skin, wearer: "girl" } }]);
        $(".items-container").append('<div class="slot" data-d="{"></div>', '<div class="slot" data-d=""></div>', materialSlot(kept));
        tick();
        expect(stars()).toHaveLength(1);
        expect($(".slot").last().find(".HHKeepMark")).toHaveLength(1);
    });

    it.each([["nothing", null], ["an empty list", "[]"], ["something else", "{}"]])("does nothing with %s stored", (_, stored) => {
        if (stored === null) localStorage.removeItem(KEEP_KEYS);
        else localStorage.setItem(KEEP_KEYS, stored);
        showUpgradePage();
        tick();
        expect(stars()).toHaveLength(0);
        expect(readLog()).not.toContain("marked to keep");
    });
});
