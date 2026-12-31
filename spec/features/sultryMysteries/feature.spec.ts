import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { loadEventScript } from "../../testHelpers/EventScript";
import { MockHelper } from "../../testHelpers/MockHelpers";

// Sultry Mysteries through its callers: the event parser, the event's "worth a
// visit" answer, the block of the pipeline and the status panel.
//
// The game's side of the grid is played by click handlers on a constructed
// page: a click on a locked square opens it a moment later and costs a key.

const PREFIX = "HHAuto_";
const EVENT_ID = "sm_event_47";
const REFRESH_SHOP = PREFIX + "Setting_sultryMysteriesEventRefreshShop";
const AUTO_OPEN = PREFIX + "Setting_sultryMysteriesAutoOpen";
const GOAL_LIST = PREFIX + "Setting_sultryMysteriesAutoOpenCollectablesList";
const STALE_RELOAD = PREFIX + "Temp_smStaleGridReload";
const EVENTS = PREFIX + "Temp_eventsList";
const AUTO_LOOP = PREFIX + "Temp_autoLoop";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

// With Math.random at 0.5 randomInterval(60, 300) = floor(0.5 * 241 + 60) = 180;
// 3600 + 180
const KEY_CHECK_SECONDS = 3780;

const FIRST_WAVE = [1, 3, 5, 8, 10, 12, 13, 15, 17, 20, 22, 24, 25, 27, 29];

interface PageOptions {
    page?: string;
    /** What the event page shows below its tabs. */
    tab?: "grid" | "shop";
    hasGridTab?: boolean;
    /** The countdown of the event, on the shop tab only; null for none. */
    countdown?: string | null;
    /** The countdown of the shop, there once the shop tab was clicked. */
    shopCountdown?: string;
    /** sm_event_data.seconds_until_event_end */
    secondsToEnd?: unknown;
    opened?: number[];
    keys?: number;
    /** The key count in the sidebar when it differs from the data; "" for an empty one. */
    sidebarKeys?: string;
    required?: number;
    /** Reward type by square; the square N hides reward N. */
    rewards?: Record<number, string>;
    /** Squares that give a key when they open. */
    keySquares?: number[];
    isRefusing?: boolean;
    isNewGridBroken?: boolean;
    /** Locked in the data, but not on the page. */
    squareWithoutLock?: number;
    popupButtonId?: string;
}

/** What the script clicked, in order. */
let clicks: string[] = [];

function showPage({
    page = "event", tab = "grid", hasGridTab = true, countdown = null, shopCountdown = "3h", secondsToEnd,
    opened = [], keys = 0, sidebarKeys, required = 15, rewards = {}, keySquares = [], isRefusing = false,
    isNewGridBroken = false, squareWithoutLock, popupButtonId,
}: PageOptions = {}) {
    const grid = Array.from({ length: 30 }, (_, index) => {
        const isOpen = opened.includes(index + 1);
        return { id_square: index + 1, is_opened: isOpen, reward_index: isOpen ? index + 1 : 0 };
    });
    let keysLeft = keys;
    Object.assign(unsafeWindow, {
        sm_event_data: {
            seconds_until_event_end: secondsToEnd,
            event_data: {
                progression: { key_amount: keys, grid },
                rewards_list: Object.fromEntries(Object.entries(rewards).map(([square, type]) => [square, { rewards: [{ type }] }])),
                grid_refresh_squares_required: required,
            },
        },
    });
    const timer = countdown === null ? "" : `<div class="timer"><span rel="expires">${countdown}</span></div>`;
    const squares = grid.map(({ id_square, is_opened }) => {
        const state = is_opened ? "unlocked" : id_square === squareWithoutLock ? "" : "locked";
        return `<div class="grid-slot ${state}" id_square="${id_square}"></div>`;
    }).join("");
    const gridTab = `<div class="get-more-keys-section"><p>${sidebarKeys ?? keys}</p></div>
        <div class="grid-slots">${squares}</div><button class="generate-new-grid"></button>`;
    MockHelper.mockPage(page, `<div id="contains_all"><div id="events">
        <div class="events-list"><a class="event-title active" href="/event.html?tab=${EVENT_ID}">Event Name</a></div>
        <div class="nc-panel">${timer}</div>
        <a id="shop_tab"></a>${hasGridTab ? `<a id="grid_tab"></a>` : ""}
        <div id="shop_tab_container"></div>
        ${tab === "grid" ? gridTab : ""}
    </div></div>`);

    $("#shop_tab").on("click", () => {
        clicks.push("shop tab");
        $("#shop_tab_container").html(`<div class="shop-section"><div class="shop-timer"><span rel="expires">${shopCountdown}</span></div></div>`);
    });
    $("#grid_tab").on("click", () => { clicks.push("grid tab"); });
    $(".grid-slots").on("click", ".locked", function () {
        const square = Number(this.getAttribute("id_square"));
        clicks.push(`open ${square}`);
        if (isRefusing) return;
        setTimeout(() => {
            this.className = "grid-slot unlocked";
            grid[square - 1].is_opened = true;
            grid[square - 1].reward_index = square;
            keysLeft += keySquares.includes(square) ? 0 : -1;
            // The game keeps the count in the sidebar; its data stays behind.
            $(".get-more-keys-section p").text(keysLeft);
            if (popupButtonId !== undefined) {
                $("body").append(`<div id="rewards_popup"><button id="${popupButtonId}" class="blue_button_L"></button></div>`);
                $("#rewards_popup button").on("click", () => {
                    clicks.push("close popup");
                    $("#rewards_popup").remove();
                });
            }
        }, 200);
    });
    $(".generate-new-grid").on("click", () => {
        clicks.push("new grid");
        if (!isNewGridBroken) setTimeout(() => $(".grid-slot").attr("class", "grid-slot locked"), 200);
    });
}

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "event",
        ...changes,
    };
}

// One grid run and one navigation per page load, so each test loads the script anew.
function loadScript() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const events = loadEventScript();
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const block = pipeline.find(({ name }) => name === "handleSultryMysteries")!;
    return {
        timers,
        parse: () => events.visitEvent(),
        isReadable: () => events.isEventReadable(EVENT_ID),
        isVisitWanted: () => events.isEventVisitWanted(EVENT_ID),
        isVisitDue: () => events.isEventVisitDue(EVENT_ID),
        clearEventData: () => events.clearEventData("event_1"),
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        run: async () => {
            const context = makeContext();
            const { ok } = await block.steps[0].fn(context);
            return { ok, isBusy: context.busy };
        },
        /** The rows of the status panel about this event, as text. */
        renderRows: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").toArray().map(row => $(row).text())
                .filter(text => text.startsWith("Sultry Shop") || text.startsWith("Auto-Mystery"));
        },
    };
}

describe("Sultry Mysteries", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    const storedEntry = () => JSON.parse(sessionStorage.getItem(EVENTS) ?? "{}")[EVENT_ID];
    const switchOn = (...keys: string[]) => keys.forEach(key => localStorage.setItem(key, "true"));
    const register = (changes: object = {}) => sessionStorage.setItem(EVENTS, JSON.stringify({
        [EVENT_ID]: {
            id: EVENT_ID, type: "sultryMysteries", seconds_before_end: NOW + 86400000, next_refresh: NOW + 3600000,
            isCompleted: false, ...changes,
        },
    }));

    /** Where the script is going: a reload names no page. Null while it stays. */
    const readNavigation = () => {
        if (sessionStorage.getItem(AUTO_LOOP) !== "false") return null;
        const target = sessionStorage.getItem(PREFIX + "Temp_LastPageCalled");
        return target ? JSON.parse(target).page : "reload";
    };

    /** Lets the page work until the script leaves it, for a minute at most. */
    const runToNavigation = async () => {
        for (let waited = 0; waited < 60000 && readNavigation() === null; waited += 100) {
            await jest.advanceTimersByTimeAsync(100);
        }
        return readNavigation();
    };

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem(AUTO_LOOP, "true");
        clicks = [];
        MockHelper.mockDomain("www.hentaiheroes.com", "event.html", `tab=${EVENT_ID}`);
        MockHelper.mockHeroLevel(500);
        showPage();
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        document.body.innerHTML = "";
        Reflect.deleteProperty(unsafeWindow, "sm_event_data");
        restoreLocation();
    });

    describe("the entry in the event list", () => {
        beforeEach(() => switchOn(AUTO_OPEN));

        it("takes the end from the game's data, which every tab has", async () => {
            showPage({ secondsToEnd: "319404", countdown: "2h 30m" });
            const { parse, timers } = loadScript();

            await parse();

            expect(timers.getSecondsLeft("eventSultryMysteryGoing")).toBe(319404);
            // randomInterval(3600, 4000) = floor(0.5 * 401 + 3600) = 3800
            expect(storedEntry()).toEqual({
                id: EVENT_ID,
                type: "sultryMysteries",
                seconds_before_end: NOW + 319404000,
                next_refresh: NOW + 3800000,
                isCompleted: false,
            });
        });

        it.each([
            // 2 * 3600 + 30 * 60
            { name: "the countdown without the data", countdown: "2h 30m", seconds: 9000 },
            // Zero would let the entry expire at once.
            { name: "an hour without both", countdown: null, seconds: 3600 },
        ])("takes $name", async ({ countdown, seconds }) => {
            showPage({ countdown });
            const { parse, timers } = loadScript();

            await parse();

            expect(timers.getSecondsLeft("eventSultryMysteryGoing")).toBe(seconds);
            expect(storedEntry().seconds_before_end).toBe(NOW + seconds * 1000);
        });

        it("does not work the grid: that is the block's part", async () => {
            showPage({ keys: 5 });
            const { parse } = loadScript();

            await parse();
            await jest.advanceTimersByTimeAsync(5000);

            expect(clicks).toEqual([]);
        });
    });

    describe("the shop", () => {
        beforeEach(() => switchOn(REFRESH_SHOP));

        it("is opened once to read when it changes, then the grid is shown again", async () => {
            const { parse, timers } = loadScript();

            await parse();
            expect(clicks).toEqual(["shop tab"]);

            // randomInterval(300, 500) = floor(0.5 * 201 + 300) = 400
            await jest.advanceTimersByTimeAsync(400);
            // 3 * 3600 + randomInterval(60, 180) = 10800 + floor(0.5 * 121 + 60)
            expect(timers.getSecondsLeft("eventSultryMysteryShopRefresh")).toBe(10920);
            expect(clicks).toEqual(["shop tab"]);

            // randomInterval(800, 1200) = floor(0.5 * 401 + 800) = 1000
            await jest.advanceTimersByTimeAsync(1000);
            expect(clicks).toEqual(["shop tab", "grid tab"]);
        });

        it("is looked at again after a quarter of an hour when its countdown cannot be read", async () => {
            showPage({ shopCountdown: "" });
            const { parse, timers } = loadScript();

            await parse();
            await jest.advanceTimersByTimeAsync(400);

            // randomInterval(900, 1020) = floor(0.5 * 121 + 900) = 960, plus 120
            expect(timers.getSecondsLeft("eventSultryMysteryShopRefresh")).toBe(1080);
        });

        it("is left alone until it changes", async () => {
            const { parse, timers } = loadScript();
            timers.setTimer("eventSultryMysteryShopRefresh", 60);

            await parse();
            await jest.advanceTimersByTimeAsync(5000);

            expect(clicks).toEqual([]);
        });

        it("makes the event page due once it has changed", async () => {
            register();
            const { isVisitDue, timers } = loadScript();
            timers.setTimer("eventSultryMysteryShopRefresh", 60);
            expect(isVisitDue()).toBe(false);

            await jest.advanceTimersByTimeAsync(61000);

            expect(isVisitDue()).toBe(true);
        });
    });

    describe("a visit", () => {
        it.each([
            { keys: [REFRESH_SHOP], level: 500, isWanted: true },
            { keys: [AUTO_OPEN], level: 500, isWanted: true },
            { keys: [], level: 500, isWanted: false },
            // the event opens at level 15
            { keys: [REFRESH_SHOP, AUTO_OPEN], level: 14, isWanted: false },
            { keys: [REFRESH_SHOP, AUTO_OPEN], level: 15, isWanted: true },
        ])("with $keys at level $level is wanted: $isWanted", ({ keys, level, isWanted }) => {
            MockHelper.mockHeroLevel(level);
            switchOn(...keys);
            const { isReadable, isVisitWanted } = loadScript();

            expect(isReadable()).toBe(isWanted);
            expect(isVisitWanted()).toBe(isWanted);
        });

        it.each([
            { keys: [REFRESH_SHOP], isKept: true },
            { keys: [AUTO_OPEN], isKept: true },
            { keys: [], isKept: false },
        ])("keeps the entry with $keys: $isKept", ({ keys, isKept }) => {
            register();
            switchOn(...keys);

            loadScript().clearEventData();

            expect(storedEntry() !== undefined).toBe(isKept);
        });
    });

    describe("the block", () => {
        beforeEach(() => {
            switchOn(AUTO_OPEN);
            register();
        });

        it("is ready while an event runs", () => {
            expect(loadScript().isReady()).toBe(true);
        });

        it("waits for the next key check", () => {
            const { isReady, timers } = loadScript();
            timers.setTimer("eventSultryMysteryAutoOpen", 60);
            expect(isReady()).toBe(false);
        });

        it.each([
            { name: "the switch is off", prepare: () => localStorage.setItem(AUTO_OPEN, "false") },
            { name: "the level is too low", prepare: () => MockHelper.mockHeroLevel(14) },
            { name: "no event is known", prepare: () => sessionStorage.removeItem(EVENTS) },
            { name: "the event is completed", prepare: () => register({ isCompleted: true }) },
            { name: "the event has ended", prepare: () => register({ seconds_before_end: NOW - 1000 }) },
            { name: "the game refused the event", prepare: () => sessionStorage.setItem(PREFIX + "Temp_eventsGone", JSON.stringify({ [EVENT_ID]: NOW })) },
            { name: "the loop is off", prepare: () => sessionStorage.setItem(AUTO_LOOP, "false") },
        ])("is not ready when $name", ({ prepare }) => {
            prepare();
            expect(loadScript().isReady()).toBe(false);
        });

        it("leaves the tick to a block that has acted", () => {
            const { isReady } = loadScript();
            expect(isReady({ busy: true })).toBe(false);
            expect(isReady({ lastActionPerformed: "league" })).toBe(false);
            expect(isReady({ lastActionPerformed: "sultryMysteries" })).toBe(true);
        });

        it("goes to the tab of the event", async () => {
            // jsdom cannot navigate and says so.
            jest.spyOn(console, "error").mockImplementation(() => undefined);
            showPage({ page: "home" });
            const { run } = loadScript();

            expect(await run()).toEqual({ ok: true, isBusy: true });
            expect(readNavigation()).toBe("/event.html");

            await jest.advanceTimersByTimeAsync(3000);
            expect(JSON.parse(sessionStorage.getItem(PREFIX + "Temp_lastNavTarget")!)).toMatchObject({ page: "event", tab: EVENT_ID });
        });

        it("switches from the shop to the grid", async () => {
            showPage({ tab: "shop", keys: 5 });

            expect(await loadScript().run()).toEqual({ ok: true, isBusy: true });

            expect(clicks).toEqual(["grid tab"]);
        });

        it("pauses on a page without a grid", async () => {
            showPage({ tab: "shop", hasGridTab: false });
            const { run, timers } = loadScript();

            expect(await run()).toEqual({ ok: true, isBusy: false });

            expect(timers.getSecondsLeft("eventSultryMysteryAutoOpen")).toBe(KEY_CHECK_SECONDS);
            expect(readNavigation()).toBeNull();
        });

        it("ends quietly when the event is gone by the time it runs", async () => {
            showPage({ keys: 5 });
            sessionStorage.removeItem(EVENTS);

            expect(await loadScript().run()).toEqual({ ok: true, isBusy: false });

            expect(clicks).toEqual([]);
            expect(readNavigation()).toBeNull();
        });

        it("keeps the page while it works, even without the entry", async () => {
            showPage({ keys: 5 });
            const { run, isReady } = loadScript();
            await run();

            sessionStorage.removeItem(EVENTS);

            expect(isReady()).toBe(true);
        });

        it("does not start a second run beside the first", async () => {
            showPage({ keys: 5 });
            const { run } = loadScript();

            await run();
            expect(await run()).toEqual({ ok: true, isBusy: true });

            expect(clicks).toEqual(["open 1"]);
        });
    });

    describe("the grid", () => {
        beforeEach(() => {
            switchOn(AUTO_OPEN);
            register();
        });

        it("is opened in a checkerboard while there are keys, then the script goes home", async () => {
            showPage({ opened: [1], keys: 3 });
            const { run, timers } = loadScript();

            expect(await run()).toEqual({ ok: true, isBusy: true });

            expect(await runToNavigation()).toBe("/home.html");
            expect(clicks).toEqual(["open 3", "open 5", "open 8"]);
            expect(timers.getSecondsLeft("eventSultryMysteryAutoOpen")).toBe(KEY_CHECK_SECONDS);
        });

        it("spends a key it has just won", async () => {
            showPage({ keys: 1, keySquares: [1] });
            await loadScript().run();

            await runToNavigation();

            expect(clicks).toEqual(["open 1", "open 3"]);
        });

        // A click without a key opens the game's shop for keys, paid in kobans.
        it("is not touched without a key", async () => {
            showPage({ keys: 0 });
            await loadScript().run();

            expect(await runToNavigation()).toBe("/home.html");
            expect(clicks).toEqual([]);
        });

        it("trusts the sidebar before the data", async () => {
            showPage({ keys: 5, sidebarKeys: "0" });
            await loadScript().run();

            expect(await runToNavigation()).toBe("/home.html");
            expect(clicks).toEqual([]);
        });

        it("takes the keys from the data while the sidebar is empty", async () => {
            showPage({ keys: 1, sidebarKeys: "" });
            await loadScript().run();

            await runToNavigation();

            expect(clicks).toEqual(["open 1"]);
        });

        it("is replaced once enough squares are open, and the page is loaded again", async () => {
            showPage({ opened: FIRST_WAVE, keys: 5 });
            const { run, timers } = loadScript();
            await run();

            expect(await runToNavigation()).toBe("reload");
            expect(clicks).toEqual(["new grid"]);
            expect(timers.getTimer("eventSultryMysteryAutoOpen")).toBe(-1);
        });

        it("is not replaced before the rewards on the list are found", async () => {
            showPage({ opened: FIRST_WAVE, keys: 5, rewards: { 1: "gems", 4: "hard_currency", 6: "gems" } });
            localStorage.setItem(GOAL_LIST, JSON.stringify(["hard_currency"]));
            await loadScript().run();

            expect(await runToNavigation()).toBe("reload");
            expect(clicks).toEqual(["open 2", "open 4", "new grid"]);
        });

        it("pauses when the new grid does not come", async () => {
            showPage({ opened: FIRST_WAVE, isNewGridBroken: true });
            const { run, timers } = loadScript();
            await run();

            // 1000 ms, then ten more looks 400 ms apart
            await jest.advanceTimersByTimeAsync(4900);
            expect(readNavigation()).toBeNull();
            await jest.advanceTimersByTimeAsync(100);

            expect(readNavigation()).toBe("/home.html");
            expect(clicks).toEqual(["new grid"]);
            expect(timers.getSecondsLeft("eventSultryMysteryAutoOpen")).toBe(KEY_CHECK_SECONDS);
        });

        it("pauses when every square is open and no new grid is allowed", async () => {
            showPage({ opened: Array.from({ length: 30 }, (_, index) => index + 1), keys: 5, required: 31 });
            const { run, timers } = loadScript();
            await run();

            expect(readNavigation()).toBe("/home.html");
            expect(clicks).toEqual([]);
            expect(timers.getSecondsLeft("eventSultryMysteryAutoOpen")).toBe(KEY_CHECK_SECONDS);
        });

        it("pauses when the next square cannot be clicked", async () => {
            showPage({ keys: 5, squareWithoutLock: 1 });
            const { run, timers } = loadScript();
            await run();

            expect(readNavigation()).toBe("/home.html");
            expect(clicks).toEqual([]);
            expect(timers.getSecondsLeft("eventSultryMysteryAutoOpen")).toBe(KEY_CHECK_SECONDS);
        });

        it("pauses and gives the slot back when a click handler of the game fails", async () => {
            showPage({ keys: 5 });
            $(".grid-slots").on("click", ".locked", () => { throw new Error("game"); });
            const { run, timers, isReady } = loadScript();
            await run();

            expect(await runToNavigation()).toBe("/home.html");
            expect(clicks).toEqual(["open 1"]);
            expect(timers.getSecondsLeft("eventSultryMysteryAutoOpen")).toBe(KEY_CHECK_SECONDS);
            // A run that still counts as working would be ready again after the pause.
            sessionStorage.removeItem(EVENTS);
            jest.setSystemTime(NOW + 2 * KEY_CHECK_SECONDS * 1000);
            expect(isReady()).toBe(false);
        });

        // The harem button is clicked as well, unlike in the shared reward popup.
        it.each(["", "redirect-to-harem"])("closes the reward popup with the button \"%s\"", async (popupButtonId) => {
            showPage({ keys: 1, popupButtonId });
            await loadScript().run();

            await runToNavigation();

            expect(clicks).toEqual(["open 1", "close popup"]);
        });
    });

    describe("a square the game refuses", () => {
        beforeEach(() => {
            switchOn(AUTO_OPEN);
            register();
            showPage({ keys: 5, isRefusing: true });
        });

        it("reloads the page, because the grid shown may be old", async () => {
            const { run, timers } = loadScript();
            await run();

            // 650 ms, then twenty more looks 400 ms apart
            await jest.advanceTimersByTimeAsync(8600);
            expect(readNavigation()).toBeNull();
            await jest.advanceTimersByTimeAsync(50);

            expect(readNavigation()).toBe("reload");
            expect(clicks).toEqual(["open 1"]);
            expect(sessionStorage.getItem(STALE_RELOAD)).toBe(String(NOW + 8650));
            expect(timers.getTimer("eventSultryMysteryAutoOpen")).toBe(-1);
        });

        it("pauses when that happens again right after the reload", async () => {
            sessionStorage.setItem(STALE_RELOAD, String(NOW - 5000));
            const { run, timers } = loadScript();
            await run();

            expect(await runToNavigation()).toBe("/home.html");
            expect(sessionStorage.getItem(STALE_RELOAD)).toBeNull();
            expect(timers.getSecondsLeft("eventSultryMysteryAutoOpen")).toBe(KEY_CHECK_SECONDS);
        });

        it.each([
            // the refusal is noticed 8650 ms after the start; the window is 120 s
            { age: 111349, target: "/home.html" },
            { age: 111350, target: "reload" },
        ])("goes to $target when the last reload was $age ms before the run", async ({ age, target }) => {
            sessionStorage.setItem(STALE_RELOAD, String(NOW - age));
            await loadScript().run();

            await jest.advanceTimersByTimeAsync(8650);

            expect(readNavigation()).toBe(target);
        });

        it("forgets the reload once a square opens", async () => {
            showPage({ keys: 1 });
            sessionStorage.setItem(STALE_RELOAD, String(NOW - 5000));
            await loadScript().run();

            await runToNavigation();

            expect(clicks).toEqual(["open 1"]);
            expect(sessionStorage.getItem(STALE_RELOAD)).toBeNull();
        });
    });

    describe("the status panel", () => {
        it("shows a row for each timer that is set, whatever the switches say", () => {
            switchOn(PREFIX + "Setting_showInfo");
            const { renderRows, timers } = loadScript();
            expect(renderRows()).toEqual([]);

            timers.setTimer("eventSultryMysteryAutoOpen", 90);
            expect(renderRows()).toEqual(["Auto-Mystery01:30"]);

            timers.setTimer("eventSultryMysteryShopRefresh", 3600);
            expect(renderRows()).toEqual(["Sultry Shop01:00:00", "Auto-Mystery01:30"]);
        });
    });
});
