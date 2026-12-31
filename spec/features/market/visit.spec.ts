import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The visit of the market, asked through the pipeline, the page handler and the
// status panel: when the script goes there and what it stores from the page.

const NOW = 1_800_000_000_000;
const TIMER = "nextShopTime";
const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const readTemp = (name: string) => JSON.parse(sessionStorage.getItem(`HHAuto_Temp_${name}`) ?? "null");
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");

// Loading the script anew stands for a page load.
function loadPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const { restoreTimers, setTimer, getSecondsLeft } = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    restoreTimers();
    const block = pipeline.find(({ name }) => name === "handleShop")!;
    const makeContext = (changes: Partial<AutoLoopContext> = {}): AutoLoopContext => ({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "home", ...changes,
    });
    return {
        setTimer,
        readTimer: () => getSecondsLeft(TIMER),
        canStart: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        /** Runs the step and tells what it leaves for the tick. */
        runBlock: async () => {
            const context = makeContext();
            const result = await block.steps[0].fn(context);
            return { result, busy: context.busy, lastAction: context.lastActionPerformed };
        },
        /** One tick on the market page. */
        tickOnMarket: () => handlePageSpecific(makeContext({ currentPage: "shop" })),
        /** The value of the row in the status panel; null without one. */
        readRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            const row = $("#pInfo li").filter((_i, li) => $(".pInfoLabel", li).text() === "Market");
            return row.length === 0 ? null : $(".pInfoValue", row).text();
        },
    };
}

const slots = (classes: string, items: (object | string)[]) => items.map((item) =>
    `<div class="${classes}"><div class="slot" data-d='${typeof item === "string" ? item : JSON.stringify(item)}'></div></div>`).join("");
const sold = (type: string, items: object[]) => slots(`${type} merchant-inventory-item`, items);
const owned = (type: string, items: (object | string)[]) => slots(`${type} player-inventory-content`, items);
const countdown = (text: string) => `<div class="shop"><div class="shop_count"><span rel="expires">${text}</span></div></div>`;

function showMarket(content = "", around = "") {
    MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
    MockHelper.mockPage("shop", `<div id="shops">${content}<div class="gift player-inventory-content"><div class="slot"></div></div></div>${around}`);
}
function showHome() {
    MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
    MockHelper.mockPage("home");
}
/** The page gotoPage was last sent to. */
const readNavigation = () => readTemp("LastPageCalled")?.page ?? null;

const GINSENG = { quantity: 3, item: { id_item: 316, identifier: "B1", name: "Ginseng root", rarity: "legendary", value: 7 } };
const PERFUME = { quantity: 1, item: { id_item: "632", identifier: "MB1", name: "Sandalwood perfume", rarity: "mythic" } };

const restoreLocation = MockHelper.snapshotLocation();

beforeAll(() => { loadPage(); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(Math, "random").mockReturnValue(0);
    localStorage.clear();
    sessionStorage.clear();
    MockHelper.mockHeroLevel(321);
    setTemp("autoLoop", "true");
    setTemp("charLevel", "321");
    setSetting("showInfo", "true");
    setSetting("updateMarket", "true");
    setSetting("paranoia", "false");
    showHome();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.body.innerHTML = "";
    restoreLocation();
});

describe("The script goes to the market", () => {
    it("when the shop has a new offer", () => {
        const page = loadPage();
        expect(page.canStart()).toBe(true);
        page.setTimer(TIMER, 60);
        expect(page.canStart()).toBe(false);
        jest.setSystemTime(NOW + 61_000);
        expect(page.canStart()).toBe(true);
    });

    it.each([
        { title: "after a level-up", stored: "320", expected: true },
        { title: "not on the same level", stored: "321", expected: false },
        { title: "when a purchase asked for it", stored: "0", expected: true },
        { title: "on the first run", stored: null, expected: true },
        { title: "by number and not by text", stored: "99", expected: true },
    ])("$title before the offer changes", ({ stored, expected }) => {
        const page = loadPage();
        page.setTimer(TIMER, 60);
        if (stored === null) sessionStorage.removeItem("HHAuto_Temp_charLevel");
        else setTemp("charLevel", stored);
        expect(page.canStart()).toBe(expected);
    });

    it("not while something else goes on", () => {
        const page = loadPage();
        expect(page.canStart({ busy: true })).toBe(false);
        expect(page.canStart({ lastActionPerformed: "troll" })).toBe(false);
        expect(page.canStart({ lastActionPerformed: "shop" })).toBe(true);
        setTemp("autoLoop", "false");
        expect(page.canStart()).toBe(false);
    });

    it("also while a contest is awaited", () => {
        expect(loadPage().canStart({ canCollectCompetitionActive: false })).toBe(true);
    });

    const BUYING = { spendKobans0: "true", autoBuyBoosters: "true", autoBuyBoostersFilter: "B1:10" };
    it.each<{ title: string; settings: Record<string, string>; expected: boolean }>([
        { title: "nobody needs it", settings: {}, expected: false },
        { title: "a fight waits for boosters", settings: { autoLeaguesBoostedOnly: "true" }, expected: true },
        { title: "the penta drill waits for boosters", settings: { autoPentaDrillBoostedOnly: "true" }, expected: true },
        { title: "boosters are equipped automatically", settings: { autoEquipBoosters: "true" }, expected: true },
        { title: "boosters are bought", settings: BUYING, expected: true },
        { title: "boosters are bought, but no kobans may be spent", settings: { ...BUYING, spendKobans0: "false" }, expected: false },
        { title: "the list of boosters is empty", settings: { ...BUYING, autoBuyBoostersFilter: "" }, expected: false },
        { title: "the list of boosters has no entry", settings: { ...BUYING, autoBuyBoostersFilter: ";; ;" }, expected: false },
        { title: "the list of boosters cannot be read", settings: { ...BUYING, autoBuyBoostersFilter: "nonsense" }, expected: false },
        { title: "gifts are bought", settings: { autoAffW: "true" }, expected: false },
    ])("without its own switch: $title -> $expected", ({ settings, expected }) => {
        setSetting("updateMarket", "false");
        for (const [name, value] of Object.entries(settings)) setSetting(name, value);
        expect(loadPage().canStart()).toBe(expected);
    });

    it.each([
        { title: "its own switch", settings: {} },
        { title: "the boosters", settings: { updateMarket: "false", autoLeaguesBoostedOnly: "true" } },
    ])("only in a burst of the paranoia mode, for $title", ({ settings }) => {
        setSetting("paranoia", "true");
        for (const [name, value] of Object.entries(settings)) setSetting(name, value);
        const page = loadPage();
        expect(page.canStart()).toBe(false);
        page.setTimer("paranoiaSwitch", 60);
        expect(page.canStart()).toBe(true);
    });

    it("and is busy on the way", async () => {
        expect(await loadPage().runBlock()).toEqual({ result: { ok: true }, busy: true, lastAction: "shop" });
        expect(readNavigation()).toBe("/shop.html");
        expect(readTemp("storeContents")).toBeNull();
        expect(readLog()).toContain("Time to check shop.");
        expect(readLog()).toContain("Navigating to Market window.");
    });
});

describe("On the market page the script stores", () => {
    it("the four shelves of the shop, without what cannot be read", async () => {
        showMarket(sold("armor", [{ id: 1 }, { id: 2 }]) + slots("booster merchant-inventory-item", ["{broken", { id: 3 }])
            + sold("gift", [{ id: 4 }]) + sold("potion", [{ id: 5 }]) + owned("gift", [{ quantity: 1, item: { value: 1 } }]));
        expect(await loadPage().runBlock()).toEqual({ result: { ok: true }, busy: false, lastAction: "shop" });
        expect(readTemp("storeContents")).toEqual([[{ id: 1 }, { id: 2 }], [{ id: 3 }], [{ id: 4 }], [{ id: 5 }]]);
    });

    it("what the owned gifts and books give", async () => {
        showMarket(owned("gift", [{ quantity: 2, item: { value: 5 } }, "{broken", { quantity: 1, item: { value: 10 } }])
            + owned("potion", [{ quantity: 3, item: { value: 4 } }]) + sold("gift", [{ quantity: 9, item: { value: 9 } }]));
        await loadPage().runBlock();
        expect(readTemp("haveAff")).toBe(20); // 2 * 5 + 1 * 10
        expect(readTemp("haveExp")).toBe(12); // 3 * 4
    });

    it("the owned boosters, one without an item id only by its amount", async () => {
        showMarket(owned("booster", [GINSENG, PERFUME, { quantity: 5, item: { identifier: "B2", name: "Cordyceps", rarity: "rare" } }]));
        await loadPage().runBlock();
        expect(readTemp("haveBooster")).toEqual({ B1: 3, MB1: 1, B2: 5 });
        expect(readTemp("boosterIdMap")).toEqual({
            B1: { id_item: "316", identifier: "B1", name: "Ginseng root", rarity: "legendary" },
            MB1: { id_item: "632", identifier: "MB1", name: "Sandalwood perfume", rarity: "mythic" },
        });
        expect(readLog()).toContain(`counted 0 Aff, 0 Exp, Booster: {"B1":3,"MB1":1,"B2":5}`);
        expect(readLog()).toContain("  Booster inventory: Ginseng root [B1] id_item=316 rarity=legendary qty=3");
    });

    it("nothing owned as such", async () => {
        showMarket();
        await loadPage().runBlock();
        expect([readTemp("haveAff"), readTemp("haveExp"), readTemp("haveBooster"), readTemp("boosterIdMap")]).toEqual([0, 0, {}, {}]);
        expect(readTemp("storeContents")).toEqual([[], [], [], []]);
    });

    it("the level, so that only the next level-up leads back", async () => {
        setTemp("charLevel", "0");
        showMarket();
        const page = loadPage();
        await page.runBlock();
        expect(readTemp("charLevel")).toBe(321);
        expect(page.canStart()).toBe(false);
    });

    it.each([
        { title: "the countdown", around: countdown("1h 5m") + countdown("9h"), random: 0, seconds: 3961 }, // 3900 + 1 + 60
        { title: "the countdown, latest", around: countdown("1h 5m"), random: 0.9999, seconds: 4081 }, // 3900 + 1 + 180
        { title: "no countdown", around: "", random: 0, seconds: 120 }, // 60 + 60
        { title: "an empty countdown", around: countdown(""), random: 0, seconds: 120 },
        { title: "a countdown at zero", around: countdown("0s"), random: 0, seconds: 120 },
    ])("when the next offer comes, by $title", async ({ around, random, seconds }) => {
        jest.spyOn(Math, "random").mockReturnValue(random);
        showMarket("", around);
        const page = loadPage();
        await page.runBlock();
        expect(page.readTimer()).toBe(seconds);
    });
});

describe("After reading the market", () => {
    it.each<{ title: string; lastPage: string | null; expected: string | null }>([
        { title: "goes home when the script came here", lastPage: `{"page":"shop","dateTime":1}`, expected: "/home.html" },
        { title: "stays when the player came here", lastPage: null, expected: null },
        { title: "stays when the script was sent elsewhere", lastPage: `{"page":"event","dateTime":1}`, expected: "event" },
    ])("$title", async ({ lastPage, expected }) => {
        if (lastPage) setTemp("LastPageCalled", lastPage);
        showMarket();
        expect(await loadPage().runBlock()).toEqual({ result: { ok: true }, busy: false, lastAction: "shop" });
        expect(readNavigation()).toBe(expected);
        expect(readLog().includes("Go to Home after Shopping")).toBe(expected === "/home.html");
    });
});

describe("The market page, opened by whomever", () => {
    it("is read after 0.3 s while the boosters are unknown", async () => {
        showMarket(owned("booster", [GINSENG]));
        const page = loadPage();
        await page.tickOnMarket();
        jest.advanceTimersByTime(299);
        expect(readTemp("haveBooster")).toBeNull();
        jest.advanceTimersByTime(1);
        expect(readTemp("haveBooster")).toEqual({ B1: 3 });
    });

    it("is left alone when they are known", async () => {
        setTemp("haveBooster", "{}");
        setTemp("boosterIdMap", "{}");
        showMarket(owned("booster", [GINSENG]));
        const page = loadPage();
        await page.tickOnMarket();
        jest.advanceTimersByTime(1000);
        expect(readTemp("haveBooster")).toEqual({});
    });
});

describe("The status panel", () => {
    it("shows the time to the next offer while the switch is on", () => {
        const page = loadPage();
        page.setTimer(TIMER, 3600);
        expect(page.readRow()).toBe("01:00:00");
        setSetting("updateMarket", "false");
        expect(page.readRow()).toBeNull();
    });
});
