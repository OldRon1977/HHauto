import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import type { RawArmor } from "../../testHelpers/ArmorData";
import { MockHelper } from "../../testHelpers/MockHelpers";

// "Upgrade Gear" on the market and "Level-up gear" on the team page, asked
// through the page handler: the plan, the run on the two upgrade pages, the
// hand-over between the items and the ways a run ends. Which items are chosen
// is in upgrade.spec.ts.
//
// The hero of these tests has class 3 and a team of theme "sun".

const HERO_QUEUE = "HHAuto_Temp_gearUpgradeQueue";
const GIRL_QUEUE = "HHAuto_Temp_girlGearUpgradeQueue";
const REOPEN_TAB = "HHAuto_Temp_gearReopenArmorTab";
const WORK_PAUSE = "HHAuto_Temp_workPause";
const AUTO_LOOP = "HHAuto_Temp_autoLoop";
const LAST_PAGE = "HHAuto_Temp_LastPageCalled";
const THEME = "HHAuto_Temp_teamTheme";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

// randomInterval(a, b) is the middle of the two, see beforeEach.
const AUTO_SELECT_MS = 950;
const LEVEL_UP_MS = 2000;
const SCROLL_MS = 750;

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "player_inventory", "item_to_upgrade", "availableGirls"];
const saved: Record<string, unknown> = {};
const scrollTo = window.scrollTo;

let handlePageSpecific: (context: AutoLoopContext) => Promise<void>;

function loadPage() {
    jest.resetModules();
    ({ handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers"));
}

const tick = (currentPage = "") => {
    void handlePageSpecific({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage,
    });
};
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

interface QueueEntry { id: number; name: string; slot: number; startedAt?: number; tries?: number; moneyToKeep?: number }

const store = (key: string, queue: QueueEntry[]) => { localStorage.setItem(key, JSON.stringify(queue)); };
const readQueue = (key: string) => JSON.parse(localStorage.getItem(key) ?? "null") as QueueEntry[] | null;
const pauseWork = (zone: "gear" | "team") => {
    sessionStorage.setItem(WORK_PAUSE, JSON.stringify({ since: NOW, lastActivity: NOW, zone, returnToZone: false }));
};
const readPause = () => JSON.parse(sessionStorage.getItem(WORK_PAUSE) ?? "null") as { zone: string; returnToZone: boolean } | null;
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");
/** The addresses the run went to. jsdom does not leave the page. */
const visited = () => Array.from(readLog().matchAll(/Gear: navigating to (\S+)/g), ([, address]) => address);
const isLoopOn = () => sessionStorage.getItem(AUTO_LOOP) === "true";
const isGoingHome = () => (sessionStorage.getItem(LAST_PAGE) ?? "").includes('"/home.html"');

const title = () => $("#HHAutoPopupGlobalTitle").text();
const popupText = () => $("#HHAutoPopupGlobalContent").text().replace(/\s+/g, " ").trim();
const rows = () => $("#HHAutoPopupGlobalContent table tr").toArray().slice(1)
    .map((row) => $(row).find("td").toArray().map((cell) => $(cell).text().trim()));

const restoreLocation = MockHelper.snapshotLocation();

beforeAll(() => { loadPage(); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    jest.spyOn(console, "log").mockImplementation(() => {});
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => {});
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem(AUTO_LOOP, "true");
    localStorage.setItem("HHAuto_Setting_showMarketTools", "true");
    localStorage.setItem(THEME, "sun");
    GAME_KEYS.forEach((key) => { saved[key] = game[key]; });
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {}, currencies: { soft_currency: 1_000_000 } },
        general: { hh_ajax: (_: unknown, onAnswer: (data: unknown) => void) => { onAnswer({ success: true, items: [] }); } },
    };
    window.scrollTo = () => {};
    loadPage();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("click");
    GAME_KEYS.forEach((key) => { game[key] = saved[key]; });
    window.scrollTo = scrollTo;
    document.body.innerHTML = "";
    restoreLocation();
});

const armor = (rarity: string, subtype: number, level: number, ids: object, name: string, heroClass = "3", theme = "sun"): RawArmor => ({
    ...ids, level, item: { rarity },
    skin: { identifier: `S${subtype}`, subtype, wearer: "hero", name },
    caracs: { carac1: 1, carac2: 1, carac3: 1, endurance: 1, chance: 1 },
    ...(rarity === "mythic" && { resonance_bonuses: {
        class: { identifier: heroClass, resonance: "damage", bonus: 1 },
        theme: { identifier: theme, resonance: "chance", bonus: 1 },
    } }),
});
const worn = (id: number) => ({ id_member_armor_equipped: id });
const stock = (id: number) => ({ id_member_armor: id });

function showMarket(wornItems: RawArmor[], inventory: unknown = [], tab = "armor") {
    MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
    MockHelper.mockPage("shop", `
        <div id="equiped"><div class="armor"></div></div>
        <div class="my-hero-switch-tab active" type="${tab}"></div>
        <div id="my-hero-equipement-tab-container"><div class="bottom-container"></div></div>`);
    wornItems.forEach((item) => {
        $(`<div id_item="${item.id_member_armor_equipped}"></div>`).attr("data-d", JSON.stringify(item)).appendTo("#equiped .armor");
    });
    game.player_inventory = { armor: inventory };
}

async function openHeroPlan() {
    tick("shop");
    $("#HHGearMenu").trigger("click");
    $("[data-gear-action=upgrade]").trigger("click");
    await pass(1000);
}

describe("The plan of Upgrade Gear", () => {
    const WORN = [
        armor("mythic", 1, 3, worn(11), "Other class", "1", "water"),
        armor("mythic", 2, 20, worn(12), "At the cap"),
        armor("mythic", 4, 7, worn(14), "Class only", "3", "water"),
        armor("mythic", 5, 1, worn(15), "<b>Both</b>"),
        armor("legendary", 6, 400, worn(16), "Legendary"),
    ];
    const STOCK = [
        armor("legendary", 1, 400, stock(101), "L"), armor("legendary", 2, 400, stock(102), "L"),
        armor("epic", 3, 400, stock(103), "E"), armor("mythic", 3, 1, stock(104), "M"),
    ];

    it("lists the worn mythics below the cap, the best match first, and the material", async () => {
        showMarket(WORN, STOCK);
        await openHeroPlan();
        expect(title()).toBe("Upgrade Gear");
        expect(rows()).toEqual([
            ["5 Pet", "<b>Both</b>", "lvl 1", "mythic, class + theme"],
            ["4 Flag", "Class only", "lvl 7", "mythic, class"],
            ["1 Head", "Other class", "lvl 3", "mythic"],
        ]);
        expect(popupText()).toMatch(/Legendary[^:]*: 2, [^:]*Epic[^:]*: 1\./i);
        expect(popupText()).not.toContain("No team theme known");
        expect($("#HHGearUpgradeStart").text()).toContain("Level all worn mythics (3)");
        expect(readLog()).toContain("3 worn mythic(s) below level 20, material stock 2 legendary + 1 epic.");
    });

    it("needs no team theme", async () => {
        localStorage.removeItem(THEME);
        showMarket(WORN, STOCK);
        await openHeroPlan();
        expect(popupText()).toContain("No team theme known");
        // Both match the class, then the slot decides.
        expect(rows().map(([slot]) => slot)).toEqual(["4 Flag", "5 Pet", "1 Head"]);
    });

    it.each([
        ["every worn mythic is at the cap", [WORN[1]], [], /^Every mythic item you are wearing is already at the maximum level\./],
        ["no mythic is worn", [WORN[4]], [STOCK[3]], /^You have not equipped any mythic item yet\..*Mythic items in your inventory: 1$/],
        ["there is no mythic", [WORN[4]], [STOCK[0]], /^You do not own any mythic item yet\./],
    ])("says so when %s", async (_, wornItems, inventory, message) => {
        showMarket(wornItems, inventory);
        await openHeroPlan();
        expect(popupText()).toMatch(message);
        expect($("#HHGearUpgradeStart")).toHaveLength(0);
    });

    it("stops without a hero class", async () => {
        showMarket(WORN);
        (game.shared as { Hero: object }).Hero = { infos: {} };
        await openHeroPlan();
        expect(popupText()).toBe("Could not read the hero class.");
    });

    it("stops without the inventory", async () => {
        showMarket(WORN, null);
        await openHeroPlan();
        expect(popupText()).toMatch(/^Could not read the inventory\. Nothing was changed/);
    });

    it("starts the run with the first item", async () => {
        showMarket(WORN, STOCK);
        await openHeroPlan();
        $("#HHGearUpgradeStart").trigger("click");
        expect(readQueue(HERO_QUEUE)).toEqual([
            { id: 15, name: "<b>Both</b>", slot: 5, startedAt: NOW + 1000 },
            { id: 14, name: "Class only", slot: 4, startedAt: NOW + 1000 },
            { id: 11, name: "Other class", slot: 1, startedAt: NOW + 1000 },
        ]);
        expect(visited()).toEqual(["/mythic-equipment-upgrade.html?id_member_item_equipped=15"]);
        expect(isLoopOn()).toBe(false);
        expect(readPause()).toMatchObject({ zone: "gear" });
    });
});

describe("The plan of Level-up gear", () => {
    const piece = (id: number, slot: number, level: number, rarity = "mythic") => ({
        id_girl_armor_equipped: String(id), slot_index: String(slot), level: String(level), rarity, skin: { name: `Piece ${id}` },
    });
    const GIRLS = [
        { id_girl: 1002, name: "Second", armor: [piece(21, 1, 4)] },
        { id_girl: 1001, name: "Leader", armor: [piece(31, 3, 2), piece(32, 4, 9), piece(33, 5, 10), piece(34, 6, 1, "legendary")] },
        { id_girl: 1003, name: "Not in the team", armor: [piece(41, 1, 1)] },
    ];

    function openTeamPlan(girls = GIRLS) {
        MockHelper.mockDomain("www.hentaiheroes.com", "edit-team.html", "battle_type=leagues");
        MockHelper.mockPage("edit-team", `<div id="contains_all"><section></section></div>
            <div class="team-hexagon">
                <div class="team-member-container" data-team-member-position="0" data-girl-id="1001"></div>
                <div class="team-member-container" data-team-member-position="1" data-girl-id="1002"></div>
            </div>`);
        game.availableGirls = girls;
        tick("edit-team");
        $("#hhTeamSelectionOpen").trigger("click");
        $("#hhTsLevelUpGear").trigger("click");
    }

    it("lists the mythics below level 10, the leader first, her highest level first", () => {
        openTeamPlan();
        expect(title()).toBe("Level-up gear");
        expect(rows()).toEqual([
            ["1", "Leader", "4 Flag", "Piece 32", "lvl 9"],
            ["1", "Leader", "3 Legs", "Piece 31", "lvl 2"],
            ["2", "Second", "1 Head", "Piece 21", "lvl 4"],
        ]);
        expect($("#HHGirlGearStart").text().trim()).toBe("Level up (3)");
        expect($("#HHGirlGearMoneyToKeep").val()).toBe("500000000");
    });

    it("says so when there is nothing to level", () => {
        openTeamPlan(GIRLS.map((girl) => ({ ...girl, armor: [] })));
        expect(popupText()).toBe("No girl in this team wears a mythic item below level 10.");
    });

    it("starts the run with the money to keep", () => {
        openTeamPlan();
        $("#HHGirlGearMoneyToKeep").val("2 000 000");
        $("#HHGirlGearStart").trigger("click");
        expect(readQueue(GIRL_QUEUE)).toEqual([
            { id: 32, name: "Leader / Piece 32", slot: 4, startedAt: NOW, moneyToKeep: 2_000_000 },
            { id: 31, name: "Leader / Piece 31", slot: 3, startedAt: NOW, moneyToKeep: 2_000_000 },
            { id: 21, name: "Second / Piece 21", slot: 1, startedAt: NOW, moneyToKeep: 2_000_000 },
        ]);
        expect(visited()).toEqual(["/girl-equipment-upgrade.html?id_girl_armor_equipped=32"]);
        expect(isLoopOn()).toBe(false);
        expect(readPause()).toMatchObject({ zone: "team" });
    });

    it.each(["many", "-1"])("does not start with '%s' to keep", (amount) => {
        openTeamPlan();
        $("#HHGirlGearMoneyToKeep").val(amount);
        $("#HHGirlGearStart").trigger("click");
        expect(readQueue(GIRL_QUEUE)).toBeNull();
        expect(visited()).toEqual([]);
    });
});

const HERO = {
    page: "mythic-equipment-upgrade.html", key: HERO_QUEUE, zone: "gear", cap: 20,
    item: (id: number, level: number) => ({ id_member_armor_equipped: String(id), level }),
    address: (id: number) => `/mythic-equipment-upgrade.html?id_member_item_equipped=${id}`,
} as const;
const GIRL = {
    page: "girl-equipment-upgrade.html", key: GIRL_QUEUE, zone: "team", cap: 10,
    item: (id: number, level: number) => ({ id_girl_armor_equipped: String(id), level }),
    address: (id: number) => `/girl-equipment-upgrade.html?id_girl_armor_equipped=${id}`,
} as const;

const entry = (id: number, more: Partial<QueueEntry> = {}): QueueEntry => ({ id, name: `Item ${id}`, slot: 2, startedAt: NOW, ...more });

describe("On the upgrade page", () => {
    /** What the script pressed, in order. */
    let presses: string[];
    let queueAtPress: (QueueEntry[] | null)[];

    /**
     * The game's page: Auto Select lights Level-up up once enough pieces are
     * rendered, and each scroll to the end renders 100 more.
     */
    function showUpgradePage(kind: typeof HERO | typeof GIRL, { id = 1, level, needed = 100, owned = 100, cost = 0 }: {
        id?: number; level: number; needed?: number; owned?: number; cost?: number;
    }) {
        MockHelper.mockDomain("www.hentaiheroes.com", kind.page);
        document.body.innerHTML = '<div class="items-container"></div><button id="auto-select"></button>'
            + `<button id="level-up" cost="${cost}" disabled></button>`;
        const rendered = () => $(".items-container .slot").length;
        const render = () => {
            const slots = Math.min(100, owned - rendered());
            $(".items-container").append('<div class="slot" data-d="{}"></div>'.repeat(slots));
        };
        render();
        window.scrollTo = () => { presses.push("scroll"); render(); };
        presses = [];
        queueAtPress = [];
        $("#auto-select").on("click", () => {
            presses.push("auto");
            $("#level-up").prop("disabled", rendered() < needed);
        });
        $("#level-up").on("click", () => {
            presses.push("level");
            queueAtPress.push(readQueue(kind.key));
        });
        // The level stays the one of the page load, as measured in the game.
        game.item_to_upgrade = kind.item(id, level);
        pauseWork(kind.zone);
    }

    it.each([["hero's", HERO], ["girls'", GIRL]] as const)("takes the %s item to the cap and hands the queue on before the last level", async (_, kind) => {
        store(kind.key, [entry(1, { tries: 2 }), entry(2, { tries: 1 })]);
        showUpgradePage(kind, { level: kind.cap - 2 });
        tick();
        await pass(AUTO_SELECT_MS);
        expect(presses).toEqual(["auto", "level"]);
        expect(queueAtPress[0]).toHaveLength(2);
        await pass(LEVEL_UP_MS + AUTO_SELECT_MS);
        expect(presses).toEqual(["auto", "level", "auto", "level"]);
        // 950 + 2000 + 950 ms after the start.
        expect(queueAtPress[1]).toEqual([entry(2, { startedAt: NOW + 3900, tries: 0 })]);
        expect(visited()).toEqual([]);
        // The page is still there: the run goes to the next item itself.
        await pass(LEVEL_UP_MS + AUTO_SELECT_MS);
        expect(presses.filter((press) => press === "level")).toHaveLength(2);
        expect(visited()).toEqual([kind.address(2)]);
        expect(isLoopOn()).toBe(false);
    });

    it.each([["market, on the armor tab", HERO, "true"], ["team page", GIRL, null]] as const)("ends on the %s", async (_, kind, tab) => {
        store(kind.key, [entry(1)]);
        showUpgradePage(kind, { level: kind.cap - 1 });
        sessionStorage.setItem(AUTO_LOOP, "false");
        tick();
        await pass(AUTO_SELECT_MS);
        // Before the level goes out: the game leaves the page at the cap.
        expect(queueAtPress).toEqual([[]]);
        expect(isLoopOn()).toBe(true);
        expect(readPause()).toMatchObject({ zone: kind.zone, returnToZone: true });
        expect(sessionStorage.getItem(REOPEN_TAB)).toBe(tab);
        await pass(60_000);
        expect(presses.filter((press) => press === "level")).toHaveLength(1);
        expect(visited()).toEqual([]);
        expect(isGoingHome()).toBe(false);
    });

    it("skips an item that is at the cap already", async () => {
        store(HERO_QUEUE, [entry(1), entry(2)]);
        showUpgradePage(HERO, { level: 20 });
        tick();
        await pass(AUTO_SELECT_MS);
        expect(presses).toEqual(["auto"]);
        expect(visited()).toEqual([HERO.address(2)]);
        expect(readQueue(HERO_QUEUE)).toEqual([entry(2, { startedAt: NOW + AUTO_SELECT_MS, tries: 0 })]);
    });

    it("scrolls until the material is enough, asking after every fifth time", async () => {
        store(HERO_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { level: 5, needed: 300, owned: 2000 });
        tick();
        await pass(AUTO_SELECT_MS + 5 * SCROLL_MS + AUTO_SELECT_MS);
        expect(presses).toEqual(["auto", "scroll", "scroll", "scroll", "scroll", "scroll", "auto", "level"]);
        // 100 on arrival, 100 more with each of the five.
        expect(readLog()).toContain("material list 100 -> 600 piece(s) after scrolling; Auto Select covers the next level.");
    });

    it("asks once more at the end of a list that grew since", async () => {
        store(HERO_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { level: 5, needed: 250, owned: 300 });
        tick();
        // Two scrolls that bring the rest, two that bring nothing.
        await pass(AUTO_SELECT_MS + 4 * SCROLL_MS + AUTO_SELECT_MS);
        expect(presses).toEqual(["auto", "scroll", "scroll", "scroll", "scroll", "auto", "level"]);
        expect(readLog()).toContain("material list 100 -> 300 piece(s) after scrolling; Auto Select covers the next level.");
    });

    it("does not ask again when the list did not grow", async () => {
        store(HERO_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { level: 5, needed: 250, owned: 100 });
        tick();
        await pass(AUTO_SELECT_MS + 2 * SCROLL_MS);
        expect(presses).toEqual(["auto", "scroll", "scroll"]);
        expect(readQueue(HERO_QUEUE)).toEqual([]);
    });

    it("scrolls the element the list is in", async () => {
        store(HERO_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { level: 5, needed: 300 });
        const list = $(".items-container").css("overflow-y", "auto")[0];
        Object.defineProperty(list, "scrollHeight", { value: 900 });
        Object.defineProperty(list, "clientHeight", { value: 200 });
        tick();
        await pass(AUTO_SELECT_MS);
        expect(list.scrollTop).toBe(900);
    });

    it.each([["market", HERO, "true"], ["team page", GIRL, null]] as const)("goes back to the %s when the material is short", async (_, kind, tab) => {
        store(kind.key, [entry(1), entry(2)]);
        showUpgradePage(kind, { level: 5, needed: 300, owned: 200 });
        sessionStorage.setItem(AUTO_LOOP, "false");
        tick();
        // One scroll that brings the rest, two that bring nothing.
        await pass(AUTO_SELECT_MS + 3 * SCROLL_MS + AUTO_SELECT_MS);
        expect(presses).toEqual(["auto", "scroll", "scroll", "scroll", "auto"]);
        expect(readQueue(kind.key)).toEqual([]);
        expect(isLoopOn()).toBe(true);
        expect(readPause()).toMatchObject({ zone: kind.zone, returnToZone: true });
        expect(sessionStorage.getItem(REOPEN_TAB)).toBe(tab);
        expect(readLog()).toContain("upgrade run stopped -- not enough material left for another level. Back to where it started.");
        expect(visited()).toEqual([]);
        expect(isGoingHome()).toBe(false);
    });

    it("stops scrolling after 60 times", async () => {
        store(HERO_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { level: 5, needed: Infinity, owned: 100_000 });
        tick();
        await pass(AUTO_SELECT_MS + 60 * SCROLL_MS + 12 * AUTO_SELECT_MS);
        expect(presses.filter((press) => press === "scroll")).toHaveLength(60);
        expect(readLog()).toContain("stopped scrolling the material list at 6100 piece(s) after 60 passes");
        expect(readQueue(HERO_QUEUE)).toEqual([]);
    });

    it("keeps the money it was told to keep", async () => {
        // 1,000,000 - 2 * 300,000 = 400,000; a third level would leave 100,000.
        store(GIRL_QUEUE, [entry(1, { moneyToKeep: 400_000 }), entry(2, { moneyToKeep: 400_000 })]);
        showUpgradePage(GIRL, { level: 1, cost: 300_000 });
        tick();
        await pass(60_000);
        expect(presses.filter((press) => press === "level")).toHaveLength(2);
        expect(readQueue(GIRL_QUEUE)).toEqual([]);
        expect(readPause()).toMatchObject({ returnToZone: true });
        expect(readLog()).toContain("the next level costs 300000 and would take the money below 400000");
    });

    it("spends whatever a level costs without such a limit", async () => {
        store(HERO_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { level: 18, cost: 900_000 });
        tick();
        await pass(60_000);
        expect(presses.filter((press) => press === "level")).toHaveLength(2);
    });

    it("spends nothing on an item that is not the one in the queue", async () => {
        store(HERO_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { id: 7, level: 5 });
        sessionStorage.setItem(AUTO_LOOP, "false");
        tick();
        await pass(60_000);
        expect(presses).toEqual([]);
        expect(readQueue(HERO_QUEUE)).toEqual([]);
        expect(isLoopOn()).toBe(true);
        expect(readPause()).toBeNull();
        // The player chose the page.
        expect(isGoingHome()).toBe(false);
    });

    it("goes home after an error", async () => {
        store(HERO_QUEUE, [entry(1), entry(2)]);
        showUpgradePage(HERO, { level: 5 });
        $("#auto-select").off("click").on("click", () => { throw new Error("broken page"); });
        tick();
        await pass(0);
        expect(readQueue(HERO_QUEUE)).toEqual([]);
        expect(readPause()).toBeNull();
        expect(isGoingHome()).toBe(true);
        expect(readLog()).toContain("upgrade run stopped -- error: Error: broken page Going home.");
        expect(sessionStorage.getItem(REOPEN_TAB)).toBeNull();
    });

    it("works on one item at a time, however often the handler runs", async () => {
        store(HERO_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { level: 5 });
        tick();
        tick();
        await pass(500);
        tick();
        expect(presses).toEqual(["auto"]);
    });

    it.each([
        ["nothing", null], ["an empty list", "[]"], ["something else", '{"id":1}'],
    ])("does nothing with %s in the queue", async (_, stored) => {
        if (stored !== null) localStorage.setItem(HERO_QUEUE, stored);
        showUpgradePage(HERO, { level: 5 });
        tick();
        await pass(60_000);
        expect(presses).toEqual([]);
        expect(readPause()).toMatchObject({ returnToZone: false });
    });

    it("leaves the queue of the other page alone", async () => {
        store(GIRL_QUEUE, [entry(1)]);
        showUpgradePage(HERO, { level: 5 });
        tick();
        await pass(60_000);
        expect(presses).toEqual([]);
        expect(readQueue(GIRL_QUEUE)).toEqual([entry(1)]);
    });
});

describe.each([
    // The market hands on whatever tab is open.
    ["market", HERO, GIRL_QUEUE, () => { showMarket([], [], "booster"); tick("shop"); }],
    ["girl page", GIRL, HERO_QUEUE, () => {
        MockHelper.mockDomain("www.hentaiheroes.com", "/girl/1001", "resource=equipment");
        MockHelper.mockPage("girl");
        tick("girl");
    }],
] as const)("The hand-over on the %s", (_, kind, otherQueue, land) => {
    beforeEach(() => { pauseWork(kind.zone); });

    it("opens the next item, once per page load", () => {
        store(kind.key, [entry(1), entry(2)]);
        land();
        expect(visited()).toEqual([kind.address(1)]);
        expect(readQueue(kind.key)).toEqual([entry(1, { tries: 1 }), entry(2)]);
        expect(isLoopOn()).toBe(false);
        land();
        expect(visited()).toHaveLength(1);
        expect(readQueue(kind.key)![0].tries).toBe(1);
    });

    it("skips an item that did not open three times", () => {
        store(kind.key, [entry(1, { tries: 2 }), entry(2)]);
        land();
        expect(visited()).toEqual([kind.address(1)]);
        loadPage();
        land();
        expect(visited()).toEqual([kind.address(1), kind.address(2)]);
        expect(readQueue(kind.key)).toEqual([entry(2, { tries: 0 })]);
    });

    it("ends the run when the last item did not open", () => {
        store(kind.key, [entry(1, { tries: 3 })]);
        sessionStorage.setItem(AUTO_LOOP, "false");
        land();
        expect(visited()).toEqual([]);
        expect(readQueue(kind.key)).toEqual([]);
        expect(isLoopOn()).toBe(true);
        expect(readPause()).toMatchObject({ returnToZone: true });
    });

    it("goes home with a queue nobody touched for 90 s", () => {
        store(kind.key, [entry(1, { startedAt: NOW - 90_000 })]);
        land();
        expect(visited()).toEqual([]);
        expect(readQueue(kind.key)).toEqual([]);
        expect(readPause()).toBeNull();
        expect(isGoingHome()).toBe(true);
    });

    it("goes on with one that is a moment younger", () => {
        store(kind.key, [entry(1, { startedAt: NOW - 89_999 })]);
        land();
        expect(visited()).toEqual([kind.address(1)]);
    });

    it("only drops the old queue when the player no longer works here", () => {
        sessionStorage.removeItem(WORK_PAUSE);
        store(kind.key, [entry(1, { startedAt: undefined })]);
        land();
        expect(readQueue(kind.key)).toEqual([]);
        expect(isGoingHome()).toBe(false);
    });

    it("leaves the other run's queue alone", () => {
        store(otherQueue, [entry(1)]);
        land();
        expect(visited()).toEqual([]);
        expect(readQueue(otherQueue)).toEqual([entry(1)]);
    });
});
