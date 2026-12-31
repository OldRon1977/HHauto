import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import type { RawArmor } from "../../testHelpers/ArmorData";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The HH Gear menu on the market, asked through the page handler: where the
// button is, the plan of the two "best gear" actions, and putting it on.
//
// The hero of these tests has class 3 and a team of theme "sun".

const REOPEN_TAB = "HHAuto_Temp_gearReopenArmorTab";
const SWAP_LOG = "HHAuto_Temp_gearSwapLog";
const THEME = "HHAuto_Temp_teamTheme";
const AUTO_LOOP = "HHAuto_Temp_autoLoop";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const ANSWER_MS = 100;

type Request = Record<string, unknown>;

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "player_inventory"];
const saved: Record<string, unknown> = {};

let tick: () => void;
let requests: Request[];
/** What the game answers, by the action; without an entry the request stays open. */
let answers: Record<string, (request: Request) => unknown>;

function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "shop",
    };
    tick = () => { void handlePageSpecific(context); };
}

/** A legendary with the same value on all five stats; it has no resonance. */
const legendary = (subtype: number, value: number, ids: object, name = "Legendary"): RawArmor => ({
    ...ids, level: 400, item: { rarity: "legendary" },
    skin: { identifier: `L${subtype}`, subtype, wearer: "hero", name },
    caracs: { carac1: value, carac2: value, carac3: value, endurance: value, chance: value },
});

/** A mythic for class 3 and theme sun. Level 20: 3 * 4000 + 4000 + 5000 = 21000 points, level 1: 3 * 2100 + 2100 + 3100 = 11500. */
const mythic = (subtype: number, level: 1 | 20, id: number, name = "Mythic"): RawArmor => ({
    id_member_armor: id, level, item: { rarity: "mythic" },
    skin: { identifier: `M${subtype}`, subtype, wearer: "hero", name },
    caracs: level === 20
        ? { carac1: 4000, carac2: 4000, carac3: 4000, endurance: 4000, chance: 5000 }
        : { carac1: 2100, carac2: 2100, carac3: 2100, endurance: 2100, chance: 3100 },
    resonance_bonuses: {
        class: { identifier: "3", resonance: "damage", bonus: level === 20 ? 2 : 0.1 },
        theme: { identifier: "sun", resonance: "chance", bonus: level === 20 ? 4 : 0.2 },
    },
});

// 5 * 4140 = 20700 and 5 * 2400 = 12000 points.
const WORN = [
    legendary(2, 4140, { id_member_armor_equipped: 1 }, "Worn body"),
    legendary(4, 2400, { id_member_armor_equipped: 2 }, "Worn flag"),
];
const INVENTORY = [mythic(2, 20, 102, "Capped body"), mythic(4, 1, 104, "New flag")];

const TABS = ["booster", "armor", "player-stats"] as const;

function showMarket({ tab = "armor", worn = WORN, inventory = INVENTORY }: {
    tab?: typeof TABS[number]; worn?: RawArmor[]; inventory?: unknown;
} = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
    MockHelper.mockPage("shop", `
        <div id="equiped"><div class="armor"></div></div>
        ${TABS.map((type) => `<div class="my-hero-switch-tab ${type === tab ? "active" : ""}" type="${type}"></div>`).join("")}
        <div id="my-hero-equipement-tab-container"><div class="bottom-container"></div></div>`);
    worn.forEach((item) => {
        $(`<div id_item="${item.id_member_armor_equipped}"></div>`).attr("data-d", JSON.stringify(item)).appendTo("#equiped .armor");
    });
    game.player_inventory = { armor: inventory };
}

const switchTab = (type: typeof TABS[number]) => {
    $(".my-hero-switch-tab").removeClass("active").filter(`[type=${type}]`).addClass("active").trigger("click");
};
const buttons = () => $("#HHGearButtons #HHGearMenu").length;
const title = () => $("#HHAutoPopupGlobalTitle").text();
const popupText = () => $("#HHAutoPopupGlobalContent").text().replace(/\s+/g, " ").trim();
const rows = () => $("#HHAutoPopupGlobalContent table tr").toArray().slice(1)
    .map((row) => $(row).find("td").toArray().map((cell) => $(cell).text().trim()));
const equipButton = () => $("#HHGearExecute");
const status = () => $("#HHGearStatus").text();
const isReloading = () => sessionStorage.getItem(AUTO_LOOP) === "false";
const readSwaps = () => JSON.parse(localStorage.getItem(SWAP_LOG) ?? "[]");
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

/** Opens the menu and picks an action. */
async function choose(action: "current" | "possible") {
    tick();
    $("#HHGearMenu").trigger("click");
    $(`[data-gear-action=${action}]`).trigger("click");
    await pass(1000);
}

const restoreLocation = MockHelper.snapshotLocation();

beforeAll(() => { loadPage(); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    // randomInterval(600, 1200) is 900, randomInterval(1200, 1800) is 1500.
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    jest.spyOn(console, "log").mockImplementation(() => {});
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem(AUTO_LOOP, "true");
    localStorage.setItem("HHAuto_Setting_showMarketTools", "true");
    localStorage.setItem(THEME, "sun");
    GAME_KEYS.forEach((key) => { saved[key] = game[key]; });
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {} },
        general: { hh_ajax: (request: Request, onAnswer: (data: unknown) => void) => {
            requests.push(request);
            const answer = answers[String(request.action)];
            if (answer) setTimeout(() => onAnswer(answer(request)), ANSWER_MS);
        } },
    };
    requests = [];
    answers = {
        market_get_armor: () => ({ success: true, items: [] }),
        market_equip_armor: ({ id_member_armor }) => ({ success: true, unequipped_armor: { id_member_armor: Number(id_member_armor) + 1000 } }),
    };
    loadPage();
    showMarket();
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

describe("The button", () => {
    it("is on the armor tab once, however often the handler runs", () => {
        tick();
        tick();
        expect(buttons()).toBe(1);
        expect($("#my-hero-equipement-tab-container .bottom-container").text()).toContain("HH Gear");
    });

    it("needs the market tools switched on", () => {
        localStorage.setItem("HHAuto_Setting_showMarketTools", "false");
        tick();
        expect(buttons()).toBe(0);
    });

    it("follows the tab 400 ms after the click, without a tick", async () => {
        showMarket({ tab: "booster" });
        tick();
        expect(buttons()).toBe(0);
        switchTab("armor");
        await pass(399);
        expect(buttons()).toBe(0);
        await pass(1);
        expect(buttons()).toBe(1);
        switchTab("player-stats");
        await pass(400);
        expect(buttons()).toBe(0);
    });

    it("removes copies of itself", () => {
        tick();
        $("#HHGearButtons").clone().appendTo(".bottom-container");
        tick();
        expect(document.querySelectorAll("#HHGearButtons")).toHaveLength(1);
    });

    it("opens the menu and starts the work pause for the market", () => {
        tick();
        $("#HHGearMenu").trigger("click");
        expect($("#HHAutoPopupGlobalPopup").attr("class")).toBe("HHGearPreview");
        expect(title()).toBe("HH Gear");
        expect($("[data-gear-action]").toArray().map(({ dataset }) => dataset.gearAction)).toEqual(["current", "possible", "upgrade", "keep"]);
        // The tooltip is shown as plain text.
        expect($("[data-gear-action=keep] .sub").text()).toMatch(/^Marks the mythic pieces worth keeping with a star, so everything unmarked/);
        expect(JSON.parse(sessionStorage.getItem("HHAuto_Temp_workPause")!)).toMatchObject({ zone: "gear", zoneUrl: "/shop.html" });
    });

    it.each([
        ["upgrade", "Upgrade Gear"],
        ["keep", "Mark Keepers"],
    ])("leads to the action '%s'", async (action, expected) => {
        tick();
        $("#HHGearMenu").trigger("click");
        $(`[data-gear-action=${action}]`).trigger("click");
        await pass(1000);
        expect(title()).toBe(expected);
    });
});

describe("The armor tab after the reload", () => {
    beforeEach(() => {
        sessionStorage.setItem(REOPEN_TAB, "true");
        showMarket({ tab: "booster" });
    });

    it("is clicked until it is open, once in 1.5 s", async () => {
        let clicks = 0;
        $(".my-hero-switch-tab[type=armor]").on("click", () => { clicks++; });
        tick();
        expect(clicks).toBe(1);
        await pass(1499);
        tick();
        expect(clicks).toBe(1);
        await pass(1);
        tick();
        expect(clicks).toBe(2);
        expect(sessionStorage.getItem(REOPEN_TAB)).toBe("true");
        $(".my-hero-switch-tab").removeClass("active").filter("[type=armor]").addClass("active");
        tick();
        expect(sessionStorage.getItem(REOPEN_TAB)).toBeNull();
        expect(buttons()).toBe(1);
    });

    it("is given up after ten clicks", async () => {
        let clicks = 0;
        $(".my-hero-switch-tab[type=armor]").on("click", () => { clicks++; });
        for (let i = 0; i < 12; i++) {
            tick();
            await pass(1500);
        }
        expect(clicks).toBe(10);
        expect(sessionStorage.getItem(REOPEN_TAB)).toBeNull();
    });

    it("stays marked while the page before the reload is still there", () => {
        showMarket({ tab: "armor" });
        tick();
        expect(sessionStorage.getItem(REOPEN_TAB)).toBe("true");
        expect(buttons()).toBe(1);
    });
});

describe("The plan", () => {
    it("of Current Best Gear judges today's stats", async () => {
        await choose("current");
        expect(title()).toBe("Current Best Gear");
        // 21000 - 20700 = 300 points, 2 + 4 = 6 pp. The flag at level 1 is weaker than the worn one.
        expect(rows()).toEqual([
            ["1 Head", "no item owned"],
            ["2 Body", "Capped body (mythic lvl20)", "mythic, class + theme", "+300", "+6.0pp"],
            ["3 Legs", "no item owned"],
            ["4 Flag", "keep Worn flag (legendary lvl400)", "no capped mythic for this slot", "—", "—"],
            ["5 Pet", "no item owned"],
            ["6 Weapon", "no item owned"],
        ]);
        expect(popupText()).toContain("Hero class: 3, team theme: sun.");
        expect(popupText()).toContain("Carac points: +300, active resonance: +6.0pp");
        expect(equipButton().text()).toBe("Equip the planned items (1)");
        expect(readLog()).toContain("Gear [Current Best Gear]: theme=sun, 1 of 6 slots would change.");
    });

    it("of Possible Best Gear judges the stats at the cap", async () => {
        await choose("possible");
        expect(title()).toBe("Possible Best Gear");
        // The flag: 11500 - 12000 = -500 points and 0.1 + 0.2 pp today, 0.1 * 20 + 0.2 * 20 = 6 pp at level 20.
        expect(rows()[1]).toEqual(["2 Body", "Capped body (mythic lvl20)", "mythic, class + theme", "+300", "+6.0ppnow +6.0pp"]);
        expect(rows()[3]).toEqual(["4 Flag", "New flag (mythic lvl1)", "mythic, class + theme", "-500", "+6.0ppnow +0.3pp"]);
        expect(popupText()).toContain("Carac points today: -200");
        expect(popupText()).toContain("Resonance once levelled to the cap: +12.0pp");
        expect(equipButton().text()).toBe("Equip the planned items (2)");
    });

    it("of Possible Best Gear warns of a mythic whose stats do not fit its level", async () => {
        const warnings = () => $("#HHAutoPopupGlobalContent table [title]").toArray()
            .map((mark) => [$(mark).closest("tr").find("td").first().text(), $(mark).attr("title")]);
        await choose("possible");
        expect(warnings()).toEqual([]);

        // At level 1 a mythic has 2100 endurance.
        const odd = mythic(4, 1, 104, "Odd flag");
        showMarket({ inventory: [mythic(2, 20, 102), { ...odd, caracs: { ...odd.caracs, endurance: 4200 } }] });
        loadPage();
        await choose("possible");
        expect(warnings()).toEqual([["4 Flag", "This item does not follow the known mythic curve"]]);
        expect(readLog()).toContain("(this item does not follow the known mythic curve)");
    });

    it("offers nothing to equip when the best is worn", async () => {
        showMarket({ inventory: [] });
        await choose("current");
        expect(popupText()).toContain("Nothing to change: every slot already holds the best item.");
        expect(equipButton()).toHaveLength(0);
    });

    it("compares with an empty slot when nothing is worn", async () => {
        showMarket({ worn: [], inventory: [legendary(1, 100, { id_member_armor: 101 })] });
        await choose("current");
        expect(rows()[0].slice(3)).toEqual(["+500", "0.0pp"]);
        expect(readLog()).toContain("read 0 equipped items");
    });

    it("keeps an item of the inventory with the id of a worn one", async () => {
        showMarket({ inventory: [mythic(2, 20, 1, "Same id")] });
        await choose("current");
        expect(rows()[1][1]).toBe("Same id (mythic lvl20)");
    });

    it("shows a name with markup as text", async () => {
        showMarket({ inventory: [mythic(2, 20, 102, "<b>A & B</b>")] });
        await choose("current");
        expect(rows()[1][1]).toBe("<b>A & B</b> (mythic lvl20)");
    });
});

describe("The inventory", () => {
    const cursors = () => requests.map(({ id_member_armor }) => id_member_armor);
    const girlPiece = { id_member_armor: 900, skin: { subtype: 2, wearer: "girl" } };

    it("is read page by page, with the last id of each page", async () => {
        const pages = [[mythic(5, 20, 105, "Pet of page 2"), girlPiece], [mythic(6, 20, 106, "Weapon of page 3")], []];
        answers.market_get_armor = () => ({ success: true, items: pages.shift() });
        await choose("current");
        expect(requests[0]).toEqual({ action: "market_get_armor", id_member_armor: 104 });
        expect(cursors()).toEqual([104, 900, 106]);
        expect(rows()[4][1]).toBe("Pet of page 2 (mythic lvl20)");
        expect(rows()[5][1]).toBe("Weapon of page 3 (mythic lvl20)");
    });

    it("ends when the game repeats a page", async () => {
        answers.market_get_armor = () => ({ success: true, items: [mythic(5, 20, 105)] });
        await choose("current");
        expect(cursors()).toEqual([104, 105]);
        expect(equipButton()).toHaveLength(1);
    });

    // A choice from a part of the inventory would equip the wrong items.
    it("ends the action when it has no end after 120 pages", async () => {
        let id = 1000;
        answers.market_get_armor = () => ({ success: true, items: [mythic(5, 20, ++id)] });
        await choose("current");
        await pass(120 * ANSWER_MS);
        expect(requests).toHaveLength(120);
        expect(readLog()).toContain("120-request cap");
        expect(popupText()).toBe("Could not read the inventory. Nothing was changed -- see the log.");
        expect(equipButton()).toHaveLength(0);
    });

    it.each([
        ["an answer has no items", () => { answers.market_get_armor = () => ({ success: true, armor: [] }); }],
        ["the page has none", () => { showMarket({ inventory: undefined }); game.player_inventory = undefined; }],
        ["the game's request function is missing", () => { game.shared = { Hero: { infos: { class: 3 } } }; }],
        ["a request throws", () => {
            (game.shared as { general: object }).general = { hh_ajax: () => { throw new Error("offline"); } };
        }],
    ])("ends the action when %s", async (_, prepare) => {
        prepare();
        await choose("current");
        expect(popupText()).toBe("Could not read the inventory. Nothing was changed -- see the log.");
        expect(equipButton()).toHaveLength(0);
    });

    it("is read once at a time", async () => {
        answers = {};
        await choose("current");
        expect(popupText()).toBe("Reading the inventory...");
        await choose("possible");
        expect(requests).toHaveLength(1);
    });
});

describe("Without what the choice needs", () => {
    it("asks for a visit of the team page when the theme is unknown", async () => {
        localStorage.removeItem(THEME);
        await choose("current");
        expect(popupText()).toMatch(/^No team theme known yet\. Open your team page once/);
        expect(requests).toEqual([]);
    });

    it("stops without a hero class", async () => {
        (game.shared as { Hero: object }).Hero = { infos: {} };
        await choose("possible");
        expect(popupText()).toBe("Could not read the hero class.");
        expect(requests).toEqual([]);
    });
});

describe("Equipping", () => {
    const equips = () => requests.filter(({ action }) => action === "market_equip_armor");

    it("sends one item at a time, notes the ids and reloads", async () => {
        await choose("possible");
        equipButton().trigger("click");
        expect(equipButton().attr("disabled")).toBe("disabled");
        expect(status()).toBe("Equipping slot 2 (1/2)...");
        expect(equips()).toEqual([{ action: "market_equip_armor", id_member_armor: 102, rarity: "mythic" }]);
        // 100 ms for the answer, 900 ms of pause.
        await pass(999);
        expect(equips()).toHaveLength(1);
        await pass(1);
        expect(status()).toBe("Equipping slot 4 (2/2)...");
        expect(equips()[1]).toEqual({ action: "market_equip_armor", id_member_armor: 104, rarity: "mythic" });
        expect(isReloading()).toBe(false);
        await pass(ANSWER_MS);
        expect(status()).toBe("Done, reloading. Slots changed: 2");
        expect(isReloading()).toBe(true);
        expect(sessionStorage.getItem(REOPEN_TAB)).toBe("true");
        // The plan was shown at 1000 ms, the second item went on 1000 ms after the first.
        expect(readSwaps()).toEqual([
            { ts: NOW + 1100, slot: 2, equipped: 102, equippedName: "Capped body", unequipped: 1102, unequippedName: "Worn body" },
            { ts: NOW + 2100, slot: 4, equipped: 104, equippedName: "New flag", unequipped: 1104, unequippedName: "Worn flag" },
        ]);
    });

    it("keeps the last 60 swaps, the id unknown where the game names none", async () => {
        localStorage.setItem(SWAP_LOG, JSON.stringify(Array.from({ length: 60 }, (_, slot) => ({ slot }))));
        answers.market_equip_armor = () => ({ success: true });
        await choose("current");
        equipButton().trigger("click");
        await pass(ANSWER_MS);
        const swaps = readSwaps();
        expect(swaps).toHaveLength(60);
        expect(swaps[0]).toEqual({ slot: 1 });
        expect(swaps[59]).toMatchObject({ equipped: 102, unequipped: null });
    });

    it("stops at a refusal and does not reload", async () => {
        answers.market_equip_armor = ({ id_member_armor }) => ({ success: id_member_armor === 102 });
        await choose("possible");
        equipButton().trigger("click");
        await pass(5000);
        expect(status()).toBe("The game refused the swap at slot 4. 1/2");
        expect(readSwaps()).toHaveLength(1);
        expect(isReloading()).toBe(false);
        expect(sessionStorage.getItem(REOPEN_TAB)).toBeNull();
    });

    it("stops when a request throws", async () => {
        await choose("current");
        (game.shared as { general: object }).general = { hh_ajax: () => { throw new Error("offline"); } };
        equipButton().trigger("click");
        await pass(5000);
        expect(status()).toBe("The game refused the swap at slot 2. 0/1");
        expect(readLog()).toContain("equip call failed: Error: offline");
        expect(isReloading()).toBe(false);
    });

    it("says so when the game's request function is gone", async () => {
        await choose("current");
        (game.shared as { general: object }).general = {};
        equipButton().trigger("click");
        await pass(5000);
        expect(status()).toBe("The game's request function is unavailable. Nothing was changed.");
        expect(isReloading()).toBe(false);
    });
});
