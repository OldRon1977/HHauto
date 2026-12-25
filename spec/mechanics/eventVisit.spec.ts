import { loadEventScript } from "../testHelpers/EventScript";
import { MockHelper } from "../testHelpers/MockHelpers";

// Which events the home page and the event page name, and where a visit goes.

const PREFIX = "HHAuto_";
const EVENTS = PREFIX + "Temp_eventsList";
const NOW = new Date("2026-03-01T12:00:00Z").getTime();
const HOUR_MS = 3_600_000;

const SWITCHES = [
    "Setting_plusEvent",
    "Setting_plusEventMythic",
    "Setting_bossBangEvent",
    "Setting_sultryMysteriesEventRefreshShop",
    "Setting_autodpEventCollect",
    "Setting_autoLivelySceneEventCollect",
    "Setting_autoPoACollect",
];

const storeEvent = (id: string, changes: object = {}) => sessionStorage.setItem(EVENTS, JSON.stringify({
    [id]: { id, type: "event", seconds_before_end: NOW + HOUR_MS, next_refresh: NOW + HOUR_MS, isCompleted: false, ...changes },
}));
const storedEventIds = () => Object.keys(JSON.parse(sessionStorage.getItem(EVENTS) ?? "{}"));

const widget = (rel: string, id: string, content = "<p>Event Name</p>") =>
    `<div class="event-widget"><a rel="${rel}" href="/event.html?tab=${id}">${content}</a></div>`;
const showHome = (...widgets: string[]) =>
    MockHelper.mockPage("home", `<div id="contains_all"><div id="homepage">${widgets.join("")}</div></div>`);
const showEventTabs = (activeId: string, ...otherIds: string[]) =>
    MockHelper.mockPage("event", `<div id="contains_all"><div id="events"><div class="events-list">
        ${activeId ? `<a class="event-title active" href="/event.html?tab=${activeId}">Event Name</a>` : ""}
        ${otherIds.map((id) => `<a class="event-title" href="/event.html?tab=${id}">Event Name</a>`).join("")}
    </div></div></div>`);

/** Where the script went: the event tab or the page; null while it stays. */
async function readNavigation(): Promise<string | null> {
    // A navigation leaves after a pause of at most half a second.
    await jest.advanceTimersByTimeAsync(2000);
    const target = sessionStorage.getItem(PREFIX + "Temp_lastNavTarget");
    if (target === null) return null;
    const { page, tab } = JSON.parse(target);
    return tab ?? page;
}

// One navigation per page load, so each test loads the script anew.
function loadScript() {
    jest.resetModules();
    require("../../src/config/HHStoredVars");
    const timers = require("../../src/core/timers/timers") as typeof import("../../src/core/timers/timers");
    const { scanForDueEvents, visitEvent } = loadEventScript();
    timers.setTimers({});
    return { timers, scan: scanForDueEvents, visit: visitEvent };
}

describe("finding and visiting events", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // jsdom cannot navigate and says so.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        localStorage.clear();
        sessionStorage.clear();
        for (const key of SWITCHES) localStorage.setItem(PREFIX + key, "true");
        unsafeWindow.event_data = undefined;
        unsafeWindow.current_event = undefined;
        MockHelper.mockDomain();
        MockHelper.mockHeroLevel(500);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("on the home page", () => {
        it("names the events in a fixed order, whatever the order of the widgets, and the Boss Bang apart", () => {
            showHome(
                widget("lively_scene_event", "lively_scene_event_1"),
                widget("dp_event", "dp_event_1"),
                widget("sm_event", "sm_event_1"),
                widget("boss_bang_event", "boss_bang_event_1"),
                widget("mythic_event", "mythic_event_1"),
                widget("event", "event_2"),
                widget("event", "event_1"),
            );
            expect(loadScript().scan()).toEqual({
                eventIDs: ["event_2", "event_1", "mythic_event_1", "sm_event_1", "dp_event_1", "lively_scene_event_1"],
                bossBangEventIDs: ["boss_bang_event_1"],
            });
        });

        it("does not name the contests, nothing is won by a visit", () => {
            showHome(widget("cumback_contest", "cumback_contest_1"), widget("kinky_event", "kinky_event_1"));
            expect(loadScript().scan().eventIDs).toEqual([]);
        });

        it("ignores a widget without a name and a link that leads nowhere", () => {
            showHome(
                widget("event", "event_1", "<p></p>"),
                `<div class="event-widget"><a rel="mythic_event" href="#"><p>Event Name</p></a></div>`,
            );
            expect(loadScript().scan().eventIDs).toEqual([]);
        });

        it("clears the Sultry Mysteries timers once its widget is gone", () => {
            const { scan, timers } = loadScript();
            const names = ["eventSultryMysteryShopRefresh", "eventSultryMysteryAutoOpen"];
            for (const name of names) timers.setTimer(name, 600);

            showHome(widget("sm_event", "sm_event_1"));
            scan();
            expect(names.map((name) => timers.getTimer(name))).not.toContain(-1);

            showHome(widget("event", "event_1"));
            scan();
            expect(names.map((name) => timers.getTimer(name))).toEqual([-1, -1]);
        });
    });

    it("names every tab of the event page that is due, the open one first", () => {
        showEventTabs("mythic_event_1", "event_1", "boss_bang_event_1", "legendary_contest_1");
        expect(loadScript().scan()).toEqual({
            eventIDs: ["mythic_event_1", "event_1", "boss_bang_event_1"],
            bossBangEventIDs: [],
        });
    });

    describe("a visit", () => {
        it("goes to the tab of the event from another page", async () => {
            showHome();
            await expect(loadScript().visit("event_1")).resolves.toBe(true);
            await expect(readNavigation()).resolves.toBe("event_1");
        });

        it("goes to the event page when no event is named", async () => {
            showHome();
            await expect(loadScript().visit()).resolves.toBe(true);
            await expect(readNavigation()).resolves.toBe("event");
        });

        it("goes home and forgets the event when its end has passed", async () => {
            storeEvent("event_1", { seconds_before_end: NOW });
            jest.setSystemTime(NOW + 1);
            MockHelper.mockPage("shop");
            await expect(loadScript().visit("event_1")).resolves.toBe(true);
            await expect(readNavigation()).resolves.toBe("/home.html");
            expect(storedEventIds()).toEqual([]);
        });

        it("changes the tab when another event is open", async () => {
            showEventTabs("event_2", "event_1");
            await expect(loadScript().visit("event_1")).resolves.toBe(true);
            await expect(readNavigation()).resolves.toBe("event_1");
        });

        it("goes home when the event page names no open tab", async () => {
            showEventTabs("");
            await expect(loadScript().visit("event_1")).resolves.toBe(true);
            await expect(readNavigation()).resolves.toBe("/home.html");
        });

        it("stays on a tab it cannot read, without an entry", async () => {
            showEventTabs("legendary_contest_1");
            await expect(loadScript().visit("legendary_contest_1")).resolves.toBe(false);
            await expect(readNavigation()).resolves.toBeNull();
            expect(storedEventIds()).toEqual([]);
        });

        it("reads a tab once per page load while its entry is fresh", async () => {
            showEventTabs("cumback_contest_1");
            unsafeWindow.event_data = { girls: [{ shards: 10 }] } as unknown as typeof unsafeWindow.event_data;
            const { visit } = loadScript();
            await visit("cumback_contest_1");
            expect(storedEventIds()).toEqual(["cumback_contest_1"]);

            sessionStorage.removeItem(EVENTS);
            await expect(visit("cumback_contest_1")).resolves.toBe(false);
            expect(storedEventIds()).toEqual([]);
        });

        it("leaves no entry for an event whose switch is off", async () => {
            localStorage.setItem(PREFIX + "Setting_plusEvent", "false");
            showEventTabs("event_1");
            await expect(loadScript().visit("event_1")).resolves.toBe(false);
            expect(storedEventIds()).toEqual([]);
        });
    });
});
