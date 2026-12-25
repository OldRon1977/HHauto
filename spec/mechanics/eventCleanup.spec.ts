import { HHStoredVarPrefixKey as PREFIX } from "../../src/config/HHStoredVars";
import { getTimer, setTimer } from "../../src/core/timers/timers";
import { EventModule } from "../../src/Module/Events/EventModule";
import { MockHelper } from "../testHelpers/MockHelpers";

const EVENTS = PREFIX + "Temp_eventsList";
const NOW = new Date("2026-03-01T12:00:00Z").getTime();
const HOUR_MS = 3_600_000;

const SWITCHES = [
    "Setting_plusEvent",
    "Setting_plusEventMythic",
    "Setting_bossBangEvent",
    "Setting_sultryMysteriesEventRefreshShop",
    "Setting_sultryMysteriesAutoOpen",
];

function storeEvents(...entries: { id: string; type: string; [field: string]: unknown }[]) {
    const list = Object.fromEntries(entries.map((entry) => [entry.id, { seconds_before_end: NOW + HOUR_MS, ...entry }]));
    sessionStorage.setItem(EVENTS, JSON.stringify(list));
}

const storedEventIds = () => Object.keys(JSON.parse(sessionStorage.getItem(EVENTS) ?? "{}"));

const showHomePage = (tab: string) => MockHelper.mockPage("home", `<div id="contains_all"><div id="homepage">
    <div class="event-widget"><a rel="event" href="/event.html?tab=${tab}"><p>Event Name</p></a></div>
</div></div>`);

describe("tidying the event list", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain();
        for (const key of SWITCHES) localStorage.setItem(PREFIX + key, "true");
    });

    afterEach(() => {
        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    it.each([
        ["mythic", ["Setting_plusEventMythic"]],
        ["event", ["Setting_plusEvent"]],
        ["bossBang", ["Setting_bossBangEvent"]],
        ["sultryMysteries", ["Setting_sultryMysteriesEventRefreshShop", "Setting_sultryMysteriesAutoOpen"]],
    ])("drops an event of type %s once its switches are off", (type, switches) => {
        storeEvents({ id: "first", type }, { id: "other", type: "poa" });
        EventModule.clearEventData("");
        expect(storedEventIds()).toEqual(["first", "other"]);

        for (const key of switches) localStorage.setItem(PREFIX + key, "false");
        EventModule.clearEventData("");
        expect(storedEventIds()).toEqual(["other"]);
    });

    it("drops an event past its end and keeps one without a readable end", () => {
        storeEvents(
            { id: "over", type: "poa", seconds_before_end: NOW - 1 },
            { id: "ends_now", type: "poa", seconds_before_end: NOW },
            { id: "unknown", type: "poa", seconds_before_end: "soon" },
        );
        EventModule.clearEventData("");
        expect(storedEventIds()).toEqual(["ends_now", "unknown"]);
    });

    describe("the timers of the events", () => {
        const TIMERS = ["eventMythicNextWave", "eventMythicGoing", "eventGoing"];
        const runningTimers = () => TIMERS.filter((name) => getTimer(name) !== -1);

        beforeEach(() => {
            for (const name of TIMERS) setTimer(name, 600);
        });

        it("keeps the mythic ones while an unfinished mythic event is listed", () => {
            storeEvents({ id: "mythic_event_1", type: "mythic", isMythic: true });
            EventModule.clearEventData("");
            expect(runningTimers()).toEqual(["eventMythicNextWave", "eventMythicGoing"]);
        });

        it("keeps the regular one while any other unfinished event is listed", () => {
            storeEvents({ id: "path_event_1", type: "poa" });
            EventModule.clearEventData("");
            expect(runningTimers()).toEqual(["eventGoing"]);
        });

        it("clears all of them when the listed events are completed", () => {
            storeEvents(
                { id: "mythic_event_1", type: "mythic", isMythic: true, isCompleted: true },
                { id: "event_1", type: "event", isCompleted: true },
            );
            EventModule.clearEventData("");
            expect(runningTimers()).toEqual([]);
            expect(storedEventIds()).toEqual(["mythic_event_1", "event_1"]);
        });
    });

    describe("on a home page the browser shows from its history", () => {
        beforeEach(() => {
            storeEvents({ id: "path_event_1", type: "poa" });
            showHomePage("event_7");
        });

        const mockNavigationType = (type: string) => {
            Object.defineProperty(performance, "getEntriesByType", { configurable: true, value: () => [{ type }] });
        };

        afterEach(() => {
            delete (performance as unknown as Record<string, unknown>).getEntriesByType;
        });

        it("keeps an event the page does not show after going back", () => {
            mockNavigationType("back_forward");
            EventModule.parsePageForEventId();
            expect(storedEventIds()).toEqual(["path_event_1"]);
        });

        it("drops it on a page that was loaded", () => {
            mockNavigationType("navigate");
            EventModule.parsePageForEventId();
            expect(storedEventIds()).toEqual([]);
        });
    });
});
