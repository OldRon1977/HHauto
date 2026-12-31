import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// Equipping boosters, asked through the pipeline, the page handler and the
// status panel: which ones the script puts on and when it looks again.

const NOW = 1_800_000_000_000;
const HOUR = 3600;
const TIMER = "nextAutoEquipBoosterTime";
const COOLDOWN_TIMER = "nextBoosterEquipTime";

// With Math.random at 0 every delay is the shortest one.
const AFTER_EXPIRY = 15 * 60;
const MYTHIC_RECHECK = 5 * 60;
const CONFLICT_RECHECK = 45 * 60;

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`HHAuto_Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTemp = (name: string) => JSON.parse(sessionStorage.getItem(`HHAuto_Temp_${name}`) ?? "null");
const readConflicts = () => JSON.parse(localStorage.getItem("HHAuto_Temp_mythicEquipConflicts") ?? "null");
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");
/** The page gotoPage was last sent to. */
const readNavigation = () => readTemp("LastPageCalled")?.page ?? null;
const isReloading = () => readLog().includes("safeReload: scheduled");

// Loading the script anew stands for a page load.
function loadPage() {
    jest.resetModules();
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const { restoreTimers, setTimer, getSecondsLeft } = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    restoreTimers();
    const block = pipeline.find(({ name }) => name === "handleAutoEquipBoosters")!;
    const makeContext = (changes: Partial<AutoLoopContext> = {}): AutoLoopContext => ({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "home", ...changes,
    });
    return {
        setTimer,
        readTimer: () => getSecondsLeft(TIMER),
        canStart: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        /** Runs the step to its end and tells what it leaves for the tick. */
        runBlock: async () => {
            const context = makeContext();
            let isDone = false;
            const running = block.steps[0].fn(context).finally(() => { isDone = true; });
            await jest.advanceTimersByTimeAsync(0);
            while (!isDone) await jest.advanceTimersByTimeAsync(100);
            return { result: await running, busy: context.busy, lastAction: context.lastActionPerformed };
        },
        /** One tick on the market page. */
        tickOnMarket: () => handlePageSpecific(makeContext({ currentPage: "shop" })),
        /** The value of the row in the status panel; null without one. */
        readRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            const row = $("#pInfo li").filter((_i, li) => $(".pInfoLabel", li).text() === "Auto-Equip");
            return row.length === 0 ? null : $(".pInfoValue", row).text();
        },
    };
}

const DONE = { result: { ok: true }, busy: true, lastAction: "autoEquipBoosters" };
const NOTHING_DONE = { result: { ok: true }, busy: false, lastAction: "none" };

const ALL_CODES = [
    "B1", "B2", "B3", "B4",
    "MB1", "MB2", "MB3", "MB4", "MB5", "MB6", "MB7", "MB8", "MB9", "MB10", "MB11", "MB12",
];
/** The script knows the id of the perfume (MB1) itself; the others are made up. */
const makeItem = (identifier: string) => ({
    id_item: identifier === "MB1" ? "632" : String(ALL_CODES.indexOf(identifier) + 1),
    identifier,
    name: `Booster ${identifier}`,
    rarity: identifier.startsWith("MB") ? "mythic" : "legendary",
});

/** The player owns ten of each of these. */
const own = (...identifiers: string[]) => setTemp("haveBooster", Object.fromEntries(identifiers.map((id) => [id, 10])));

type Slots = Parameters<typeof MockHelper.mockBoosterInventory>[0];
/** These are equipped, as the game has just confirmed. */
function equip(slots: Slots) {
    MockHelper.mockBoosterInventory(slots);
    setTemp("boosterStatusLastUpdate", Date.now());
}
const readEquippedMythics = () => (readTemp("boosterStatus").mythic as { item: { identifier: string } }[]).map(({ item }) => item.identifier);

type Answer = "yes" | "no" | "conflict" | "refusal";

const CONFLICT = "You cannot equip this booster, it conflicts with another mythic booster already equipped.";
/** The game's error popup; its cross closes it unless it is stuck. */
function showErrorPopup(text: string, isStuck: boolean) {
    $("body").append(`<div class="popup_wrapper"><div id="simple_text_popup" class="popup"><close class="closable"></close><div class="text">${text}</div></div></div>`);
    if (!isStuck) $("close").on("click", (event) => { $(event.currentTarget).closest(".popup_wrapper").remove(); });
}

/** Lets the game answer each equip; the returned list gets the boosters asked for. */
function answerEquips(answers: Record<string, Answer> = {}, { isPopupStuck = false } = {}) {
    const requested: string[] = [];
    unsafeWindow.shared!.general = {
        hh_ajax: (params: { action: string; id_item: string }, onAnswer: (answer: object) => void) => {
            const identifier = ALL_CODES.find((code) => makeItem(code).id_item === String(params.id_item))!;
            requested.push(identifier);
            const answer = answers[identifier] ?? "yes";
            // Measured: a refusal reaches neither callback, the game only shows its popup.
            if (answer === "conflict") showErrorPopup(CONFLICT, isPopupStuck);
            else if (answer === "refusal") showErrorPopup("Something else went wrong.", isPopupStuck);
            else onAnswer({ success: answer === "yes" });
        },
    } as never;
    return requested;
}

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
    MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
    MockHelper.mockPage("home");
    setTemp("autoLoop", "true");
    setTemp("sandalwoodMaxUsages", "11");
    setTemp("boosterIdMap", Object.fromEntries(ALL_CODES.map((id) => [id, makeItem(id)])));
    own(...ALL_CODES);
    equip({});
    setSetting("showInfo", "true");
    setSetting("autoEquipBoosters", "false");
    setSetting("autoEquipBoostersSlots", "B1;B2;B3;B4");
    setSetting("autoEquipMythicBooster", "");
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.body.innerHTML = "";
    restoreLocation();
});

describe("The script looks after the boosters", () => {
    it.each<{ title: string; settings: Record<string, string>; expected: boolean }>([
        { title: "nothing is switched on", settings: {}, expected: false },
        { title: "the normal slots are to be filled", settings: { autoEquipBoosters: "true" }, expected: true },
        { title: "a mythic booster is wanted", settings: { autoEquipMythicBooster: "MB9" }, expected: true },
        { title: "the list of mythic boosters is blank", settings: { autoEquipMythicBooster: "  " }, expected: false },
        { title: "the list of mythic boosters names none", settings: { autoEquipMythicBooster: "B1;MB13" }, expected: false },
    ])("when $title -> $expected", ({ settings, expected }) => {
        for (const [name, value] of Object.entries(settings)) setSetting(name, value);
        expect(loadPage().canStart()).toBe(expected);
    });

    it("again only when the timer has run out", () => {
        setSetting("autoEquipBoosters", "true");
        const page = loadPage();
        page.setTimer(TIMER, 60);
        expect(page.canStart()).toBe(false);
        jest.setSystemTime(NOW + 61_000);
        expect(page.canStart()).toBe(true);
    });

    it("whatever was done last, because it stays on the page", () => {
        setSetting("autoEquipBoosters", "true");
        const page = loadPage();
        expect(page.canStart({ lastActionPerformed: "troll" })).toBe(true);
        expect(page.canStart({ canCollectCompetitionActive: false })).toBe(true);
        expect(page.canStart({ busy: true })).toBe(false);
        setTemp("autoLoop", "false");
        expect(page.canStart()).toBe(false);
    });

    it.each([
        { title: "the owned boosters are unknown", forget: "haveBooster" },
        { title: "their items are unknown", forget: "boosterIdMap" },
        { title: "the equipped ones were never confirmed", forget: "boosterStatusLastUpdate" },
    ])("and goes to the market first when $title", async ({ forget }) => {
        setSetting("autoEquipBoosters", "true");
        setSetting("autoEquipMythicBooster", "MB9");
        sessionStorage.removeItem(`HHAuto_Temp_${forget}`);
        const requested = answerEquips();
        const page = loadPage();
        expect(await page.runBlock()).toEqual(DONE);
        expect(readNavigation()).toBe("/shop.html");
        expect(requested).toEqual([]);
        // Leaving the page stops the loop, the next page starts it again.
        setTemp("autoLoop", "true");
        expect(page.canStart()).toBe(true);
    });

    it("trusting the equipped ones for ten minutes", async () => {
        setSetting("autoEquipBoosters", "true");
        answerEquips();
        jest.setSystemTime(NOW + 599_000);
        await loadPage().runBlock();
        expect(readNavigation()).toBeNull();
        jest.setSystemTime(NOW + 601_000);
        await loadPage().runBlock();
        expect(readNavigation()).toBe("/shop.html");
    });
});

describe("Into the normal slots go", () => {
    beforeEach(() => setSetting("autoEquipBoosters", "true"));

    const active = (...identifiers: string[]) => identifiers.map((identifier) => ({ identifier, secondsLeft: HOUR }));

    it.each([
        { title: "all of the plan when they are empty", plan: "B1;B1;B2;B4", normal: [], expected: ["B1", "B1", "B2", "B4"] },
        { title: "those of the plan that are missing", plan: "B1;B1;B2;B4", normal: active("B1", "B4"), expected: ["B1", "B2"] },
        // Three slots are free, the plan is short of four.
        { title: "as many as there are free slots", plan: "B1;B1;B2;B4", normal: active("B3"), expected: ["B1", "B1", "B2"] },
        { title: "none when all are taken, by whatever", plan: "B1;B1;B2;B4", normal: active("B3", "B3", "B3", "B3"), expected: [] },
        { title: "no more than the plan has slots", plan: "B1;B2", normal: active("B3"), expected: ["B1"] },
        { title: "one in place of an expired one", plan: "B1", normal: [{ identifier: "B1", secondsLeft: -1 }], expected: ["B1"] },
        { title: "those of a plan in small letters with commas", plan: "b3, b2", normal: [], expected: ["B3", "B2"] },
        { title: "the usual four when the plan names another booster", plan: "B1;B5", normal: [], expected: ["B1", "B1", "B2", "B4"] },
        { title: "the usual four when the plan is too long", plan: "B3;B3;B3;B3;B3", normal: [], expected: ["B1", "B1", "B2", "B4"] },
        { title: "the usual four when the plan is empty", plan: "", normal: [], expected: ["B1", "B1", "B2", "B4"] },
    ])("$title", async ({ plan, normal, expected }) => {
        setSetting("autoEquipBoostersSlots", plan);
        equip({ normal });
        const requested = answerEquips();
        expect(await loadPage().runBlock()).toEqual(expected.length > 0 ? DONE : NOTHING_DONE);
        expect(requested).toEqual(expected);
    });

    it("the next one when one is not owned or not known", async () => {
        own("B2", "B3", "B4");
        setTemp("boosterIdMap", { B1: makeItem("B1"), B2: makeItem("B2"), B4: makeItem("B4") });
        const requested = answerEquips();
        expect(await loadPage().runBlock()).toEqual(DONE);
        expect(requested).toEqual(["B2", "B4"]);
    });

    it.each<{ answer: Answer }>([{ answer: "no" }, { answer: "refusal" }])("no more after the answer \"$answer\"", async ({ answer }) => {
        const requested = answerEquips({ B2: answer });
        const page = loadPage();
        expect(await page.runBlock()).toEqual(DONE);
        expect(requested).toEqual(["B1", "B2"]);
        expect(page.canStart()).toBe(false);
    });

    it("nothing while only a mythic booster is wanted", async () => {
        setSetting("autoEquipBoosters", "false");
        setSetting("autoEquipMythicBooster", "MB9");
        const requested = answerEquips();
        expect(await loadPage().runBlock()).toEqual(DONE);
        expect(requested).toEqual(["MB9"]);
    });

    it("theirs after the mythic ones", async () => {
        setSetting("autoEquipMythicBooster", "MB9");
        setSetting("autoEquipBoostersSlots", "B4");
        const requested = answerEquips();
        await loadPage().runBlock();
        expect(requested).toEqual(["MB9", "B4"]);
    });
});

describe("Into the free mythic slots go", () => {
    const FOUR = ["MB3", "MB4", "MB5", "MB10"];
    /** The script puts the Sandalwood perfume (MB1) on itself, for mythic event girls. */
    function automatePerfume() {
        setSetting("plusEventMythic", "true");
        setSetting("plusEventMythicSandalWood", "true");
    }

    it.each<{ title: string; list: string; equipped?: string[]; owned?: string[]; hasAutomation?: boolean; expected: string[] }>([
        { title: "all of the list, in its order", list: "MB9;MB2;MB12", expected: ["MB9", "MB2", "MB12"] },
        { title: "the readable entries, each once", list: "mb9; MB2 ;B1;MB13;MB9;", expected: ["MB9", "MB2"] },
        { title: "the first five of a longer list", list: "MB2;MB3;MB4;MB5;MB6;MB7;MB8", expected: ["MB2", "MB3", "MB4", "MB5", "MB6"] },
        { title: "those not equipped yet", list: "MB9;MB2", equipped: ["MB9"], expected: ["MB2"] },
        { title: "those that are owned", list: "MB9;MB2", owned: ["MB2"], expected: ["MB2"] },
        { title: "none when none is owned", list: "MB9;MB2", owned: [], expected: [] },
        { title: "none when all five are taken", list: "MB9", equipped: [...FOUR, "MB11"], expected: [] },
        { title: "one when one is free", list: "MB9;MB2", equipped: FOUR, expected: ["MB9"] },
        { title: "the perfume like any other", list: "MB1;MB2", expected: ["MB1", "MB2"] },
        { title: "all but the perfume while that is automated", list: "MB1;MB2", hasAutomation: true, expected: ["MB2"] },
        { title: "none into the last one, kept for the automated perfume", list: "MB1;MB2", equipped: FOUR, hasAutomation: true, expected: [] },
        { title: "one into the last one once the perfume is on", list: "MB2;MB9", equipped: ["MB1", "MB3", "MB4", "MB5"], hasAutomation: true, expected: ["MB2"] },
    ])("$title", async ({ list, equipped = [], owned, hasAutomation, expected }) => {
        setSetting("autoEquipMythicBooster", list);
        if (hasAutomation) automatePerfume();
        if (owned) own(...owned);
        equip({ mythic: equipped });
        const requested = answerEquips();
        expect(await loadPage().runBlock()).toEqual(expected.length > 0 ? DONE : NOTHING_DONE);
        expect(requested).toEqual(expected);
        expect(readEquippedMythics()).toEqual([...equipped, ...expected]);
    });

    it("none whose item is unknown", async () => {
        setSetting("autoEquipMythicBooster", "MB9;MB2");
        setTemp("boosterIdMap", { MB2: makeItem("MB2") });
        const requested = answerEquips();
        await loadPage().runBlock();
        expect(requested).toEqual(["MB2"]);
    });

    it("none for a while after a failed equip", async () => {
        setSetting("autoEquipMythicBooster", "MB9");
        const requested = answerEquips();
        const page = loadPage();
        page.setTimer(COOLDOWN_TIMER, 300);
        expect(await page.runBlock()).toEqual(NOTHING_DONE);
        expect(requested).toEqual([]);
    });

    // Until the market is read again: 99 would keep a spent perfume on for 99 fights (#1874).
    it("a perfume with the doses of the last one, any other with plenty", async () => {
        setSetting("autoEquipMythicBooster", "MB1;MB6");
        setTemp("sandalwoodMaxUsages", "5");
        answerEquips();
        await loadPage().runBlock();
        expect(readTemp("boosterStatus").mythic).toEqual([
            { item: makeItem("MB1"), usages_remaining: 5 }, { item: makeItem("MB6"), usages_remaining: 99 },
        ]);
    });

    it("none after a failure that is no conflict", async () => {
        setSetting("autoEquipMythicBooster", "MB2;MB9;MB5");
        const requested = answerEquips({ MB9: "refusal" });
        await loadPage().runBlock();
        expect(requested).toEqual(["MB2", "MB9"]);
        expect(readConflicts()).toBeNull();
        expect(isReloading()).toBe(false);
    });
});

describe("A mythic booster that conflicts with an equipped one", () => {
    beforeEach(() => setSetting("autoEquipMythicBooster", "MB2;MB9;MB5"));

    it("is skipped, and its popup closed", async () => {
        const requested = answerEquips({ MB9: "conflict" });
        expect(await loadPage().runBlock()).toEqual(DONE);
        expect(requested).toEqual(["MB2", "MB9", "MB5"]);
        expect(readEquippedMythics()).toEqual(["MB2", "MB5"]);
        expect($(".popup_wrapper")).toHaveLength(0);
        expect(isReloading()).toBe(false);
    });

    it("has the page loaded anew when the popup does not close", async () => {
        answerEquips({ MB9: "conflict" }, { isPopupStuck: true });
        await loadPage().runBlock();
        expect($(".popup_wrapper")).toHaveLength(0);
        expect(isReloading()).toBe(true);
    });

    it.each([
        { title: "not while the same ones are equipped", equipped: ["MB2"], isTried: false },
        // The one it conflicts with is still there.
        { title: "not when another one was added", equipped: ["MB2", "MB6"], isTried: false },
        { title: "when they are gone", equipped: [], isTried: true },
        { title: "when one of them is gone and another one came", equipped: ["MB6"], isTried: true },
    ])("is tried again: $title", async ({ equipped, isTried }) => {
        setSetting("autoEquipMythicBooster", "MB9");
        equip({ mythic: ["MB2"] });
        answerEquips({ MB9: "conflict" });
        await loadPage().runBlock();
        expect(readConflicts()).toEqual({ MB9: "MB2" });

        equip({ mythic: equipped });
        const requested = answerEquips();
        await loadPage().runBlock();
        expect(requested).toEqual(isTried ? ["MB9"] : []);
        expect(readConflicts()).toEqual(isTried ? {} : { MB9: "MB2" });
    });

    it("ends the search with the third refusal, the next look goes on behind it", async () => {
        setSetting("autoEquipMythicBooster", "MB3;MB4;MB6;MB7;MB8");
        equip({ mythic: ["MB2"] });
        const requested = answerEquips({ MB3: "conflict", MB4: "conflict", MB6: "conflict" });
        expect(await loadPage().runBlock()).toEqual(NOTHING_DONE);
        expect(requested).toEqual(["MB3", "MB4", "MB6"]);

        equip({ mythic: ["MB2"] });
        const requestedNext = answerEquips();
        await loadPage().runBlock();
        expect(requestedNext).toEqual(["MB7", "MB8"]);
    });
});

describe("The next look comes", () => {
    const THREE_HOURS_LEFT = [{ identifier: "B1", secondsLeft: HOUR }, { identifier: "B2", secondsLeft: 3 * HOUR }];
    beforeEach(() => {
        setSetting("autoEquipBoosters", "true");
        setSetting("autoEquipBoostersSlots", "B1;B2");
        equip({ normal: THREE_HOURS_LEFT });
        answerEquips();
    });

    async function readNextLook(prepare: (page: ReturnType<typeof loadPage>) => void = () => {}) {
        const page = loadPage();
        prepare(page);
        await page.runBlock();
        return page.readTimer();
    }

    it.each([
        { random: 0, seconds: 3 * HOUR + AFTER_EXPIRY },
        { random: 0.9999, seconds: 3 * HOUR + 45 * 60 },
    ])("$seconds s later, some time after the last booster runs out", async ({ random, seconds }) => {
        jest.spyOn(Math, "random").mockReturnValue(random);
        expect(await readNextLook()).toBe(seconds);
    });

    it("soon when none is active", async () => {
        own();
        equip({});
        expect(await readNextLook()).toBe(AFTER_EXPIRY);
    });

    it("also after a failure", async () => {
        equip({ normal: [THREE_HOURS_LEFT[1]] });
        answerEquips({ B1: "no" });
        expect(await readNextLook()).toBe(3 * HOUR + AFTER_EXPIRY);
    });

    // The mythic slots do not wait for the normal boosters (#1781).
    describe("for a mythic booster", () => {
        const NOT_SOON = 3 * HOUR + AFTER_EXPIRY;
        beforeEach(() => {
            setSetting("autoEquipBoosters", "false");
            setSetting("autoEquipMythicBooster", "MB9");
        });
        const blockEquips = (page: ReturnType<typeof loadPage>) => page.setTimer(COOLDOWN_TIMER, 300);

        it("within minutes while it could be equipped", async () => {
            expect(await readNextLook(blockEquips)).toBe(MYTHIC_RECHECK);
        });

        it("within minutes also with the normal slots switched on", async () => {
            setSetting("autoEquipBoosters", "true");
            expect(await readNextLook(blockEquips)).toBe(MYTHIC_RECHECK);
        });

        it.each<{ title: string; prepare: () => void }>([
            { title: "it is not owned", prepare: () => own() },
            { title: "all slots are taken", prepare: () => equip({ normal: THREE_HOURS_LEFT, mythic: ["MB3", "MB4", "MB5", "MB10", "MB11"] }) },
            { title: "the last slot is kept for the perfume", prepare: () => {
                setSetting("plusEventMythic", "true");
                setSetting("plusEventMythicSandalWood", "true");
                equip({ normal: THREE_HOURS_LEFT, mythic: ["MB3", "MB4", "MB5", "MB10"] });
            } },
            { title: "it is the perfume, which the script puts on for a fight", prepare: () => {
                setSetting("plusEventMythic", "true");
                setSetting("plusEventMythicSandalWood", "true");
                setSetting("autoEquipMythicBooster", "MB1");
            } },
        ])("not soon when $title", async ({ prepare }) => {
            prepare();
            expect(await readNextLook(blockEquips)).toBe(NOT_SOON);
        });

        it("not soon once it is equipped", async () => {
            expect(await readNextLook()).toBe(NOT_SOON);
        });

        it("not soon when another one took the last slot", async () => {
            setSetting("autoEquipMythicBooster", "MB9;MB2");
            equip({ normal: THREE_HOURS_LEFT, mythic: ["MB3", "MB4", "MB5", "MB10"] });
            expect(await readNextLook()).toBe(NOT_SOON);
        });

        it("within the hour while it conflicts with an equipped one", async () => {
            equip({ normal: THREE_HOURS_LEFT, mythic: ["MB2"] });
            answerEquips({ MB9: "conflict" });
            expect(await readNextLook()).toBe(CONFLICT_RECHECK);
        });

        it("within minutes when one conflicts and another could be equipped", async () => {
            setSetting("autoEquipMythicBooster", "MB9;MB6;MB5");
            equip({ normal: THREE_HOURS_LEFT, mythic: ["MB2"] });
            answerEquips({ MB9: "conflict", MB6: "no" });
            expect(await readNextLook()).toBe(MYTHIC_RECHECK);
        });

        it("not later than without the conflict", async () => {
            equip({ mythic: ["MB2"] });
            answerEquips({ MB9: "conflict" });
            expect(await readNextLook()).toBe(AFTER_EXPIRY);
        });
    });
});

describe("The market page is read for the equipped boosters", () => {
    const SLOT = `<div id="equiped"><div class="booster"><div class="slot mythic" data-d='${JSON.stringify({
        id_member_booster_equipped: 1, expiration: 0, usages_remaining: 7, item: { identifier: "MB4" },
    })}'></div></div></div>`;

    it.each<{ title: string; settings: Record<string, string>; expected: string[] }>([
        { title: "nobody needs them", settings: {}, expected: [] },
        { title: "the league waits for them", settings: { autoLeaguesBoostedOnly: "true" }, expected: ["MB4"] },
        { title: "the season waits for them", settings: { autoSeasonBoostedOnly: "true" }, expected: ["MB4"] },
        { title: "the pantheon waits for them", settings: { autoPantheonBoostedOnly: "true" }, expected: ["MB4"] },
        { title: "the penta drill waits for them", settings: { autoPentaDrillBoostedOnly: "true" }, expected: ["MB4"] },
        { title: "a perfume is wanted", settings: { plusEventMythicSandalWood: "true" }, expected: ["MB4"] },
        { title: "the normal slots are filled", settings: { autoEquipBoosters: "true" }, expected: ["MB4"] },
        { title: "a mythic booster is wanted", settings: { autoEquipMythicBooster: "MB9" }, expected: ["MB4"] },
    ])("when $title -> $expected", async ({ settings, expected }) => {
        for (const [name, value] of Object.entries(settings)) setSetting(name, value);
        MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
        MockHelper.mockPage("shop", SLOT);
        await loadPage().tickOnMarket();
        jest.advanceTimersByTime(200);
        expect(readEquippedMythics()).toEqual(expected);
    });
});

describe("The status panel", () => {
    it("shows the time to the next look while the normal slots are filled", () => {
        setSetting("autoEquipBoosters", "true");
        const page = loadPage();
        page.setTimer(TIMER, HOUR);
        expect(page.readRow()).toBe("01:00:00");
        setSetting("autoEquipBoosters", "false");
        setSetting("autoEquipMythicBooster", "MB9");
        expect(page.readRow()).toBeNull();
    });
});
