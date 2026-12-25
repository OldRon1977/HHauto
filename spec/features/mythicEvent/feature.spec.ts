import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The mythic event through its callers: the event parser, the event's "worth a
// visit" answer, the block that opens event pages and the status panel.

const PREFIX = "HHAuto_";
const EVENT_ID = "mythic_event_307";
const ENABLED = PREFIX + "Setting_plusEventMythic";
const GIRL_SKINS = PREFIX + "Setting_plusGirlSkins";
const EVENTS = PREFIX + "Temp_eventsList";
const GIRLS = PREFIX + "Temp_eventsGirlz";
const MYTHIC_GIRL = PREFIX + "Temp_eventMythicGirl";
const WAVE = "eventMythicNextWave";
const END = "eventMythicGoing";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

interface EventTabOptions {
    /** Shards left in this wave; null for a tab without the panel. */
    shards?: number | null;
    /** The countdown to the next wave; null when the panel shows none. */
    wave?: string | null;
    countdown?: string | null;
}

function showEventTab({ shards = 20, wave = "15m", countdown = "2h 30m" }: EventTabOptions = {}) {
    const timer = countdown === null ? "" : `<div class="timer"><span rel="expires">${countdown}</span></div>`;
    const panel = shards === null ? "" : `<div class="shards-info"><span class="number"></span>
        ${wave === null ? "" : `<span class="timer"></span>`}</div>`;
    MockHelper.mockPage("event", `<div id="contains_all"><div id="events">
        <div class="events-list"><a class="event-title active" href="/event.html?tab=${EVENT_ID}">Event Name</a></div>
        <div class="nc-panel">${timer}<div class="nc-panel-body"><div class="nc-event-reward-container">
            <div class="nc-events-prize-locations-container">${panel}</div></div></div></div>
    </div></div>`);
    // jsdom has no innerText of its own.
    const setText = (selector: string, text: string) => {
        const element = document.querySelector<HTMLElement>(selector);
        if (element) element.innerText = text;
    };
    setText(".shards-info .number", String(shards));
    setText(".shards-info .timer", String(wave));
}

const showHome = () => MockHelper.mockPage("home", `<div id="contains_all"><div id="homepage"></div></div>`);

const TROLL_SOURCE = { name: "event_troll", anchor_source: { url: "/troll-pre-battle.html?id_opponent=4", disabled: false } };
const makeSkin = (isOwned: boolean) => ({ preview: { grade_skins_data: [{ is_released: true, is_owned: isOwned }] } });

const setEventData = (data: object | undefined) => {
    unsafeWindow.event_data = data as typeof unsafeWindow.event_data;
};
const setGirl = (changes: object = {}) => setEventData({
    girls: [{ id_girl: 1, name: "Girl", shards: 74, source: TROLL_SOURCE, ...changes }],
});

function loadScript() {
    jest.resetModules();
    require("../../../src/config/HHStoredVars");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const { EventModule } = require("../../../src/Module/Events/EventModule") as typeof import("../../../src/Module/Events/EventModule");
    const { pipeline } = require("../../../src/Service/Pipeline.config") as typeof import("../../../src/Service/Pipeline.config");
    const { updateData } = require("../../../src/Service/InfoService") as typeof import("../../../src/Service/InfoService");
    const context = { busy: false, currentPower: 0, eventIDs: [], bossBangEventIDs: [], currentPage: "home" } as unknown as AutoLoopContext;
    return {
        timers,
        parse: () => EventModule.parseEventPage(),
        getEvent: () => EventModule.getEvent(EVENT_ID),
        isVisitDue: () => EventModule.checkEvent(EVENT_ID),
        clearEventData: () => EventModule.clearEventData("event_1"),
        isParseReady: () => pipeline.find(({ name }) => name === "handleEventParsing")!.precondition(context),
        /** The rows of the status panel about the next wave, as text. */
        renderRows: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            updateData();
            return $("#pInfo li").toArray().map(row => $(row).text()).filter(text => text.startsWith("Mythic girl wave"));
        },
    };
}

describe("Mythic event", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    const storedEntry = () => JSON.parse(sessionStorage.getItem(EVENTS) ?? "{}")[EVENT_ID];
    const storedGirls = () => JSON.parse(sessionStorage.getItem(GIRLS) ?? "[]");
    const register = (changes: object = {}) => sessionStorage.setItem(EVENTS, JSON.stringify({
        [EVENT_ID]: {
            id: EVENT_ID, type: "mythic", seconds_before_end: NOW + 86400000, next_refresh: NOW + 3600000,
            isCompleted: false, isMythic: true, ...changes,
        },
    }));

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // randomInterval(3600, 4000) = floor(0.5 * 401 + 3600) = 3800
        // randomInterval(900, 1020) = floor(0.5 * 121 + 900) = 960
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem(ENABLED, "true");
        unsafeWindow.current_event = undefined;
        setGirl();
        MockHelper.mockDomain("www.hentaiheroes.com", "event.html", `tab=${EVENT_ID}`);
        MockHelper.mockHeroLevel(500);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        setEventData(undefined);
        restoreLocation();
    });

    describe("the entry in the event list", () => {
        it("ends with the countdown of the page", async () => {
            showEventTab({ countdown: "2h 30m" });
            const { parse, timers } = loadScript();

            await parse();

            // 2 * 3600 + 30 * 60
            expect(timers.getSecondsLeft(END)).toBe(9000);
            expect(storedEntry()).toEqual({
                id: EVENT_ID,
                type: "mythic",
                seconds_before_end: NOW + 9000000,
                next_refresh: NOW + 3800000,
                isCompleted: false,
                isMythic: true,
            });
        });

        it("lasts until the next visit when the page has no countdown", async () => {
            showEventTab({ countdown: null });
            const { parse, timers } = loadScript();

            await parse();

            expect(timers.getSecondsLeft(END)).toBe(3800);
            expect(storedEntry().seconds_before_end).toBe(NOW + 960000);
        });

        it.each<{ name: string; tab?: EventTabOptions; girl?: object; isCompleted: boolean }>([
            { name: "the wave has shards left", tab: { shards: 20, wave: null }, isCompleted: false },
            { name: "the wave is empty and another one follows", tab: { shards: 0, wave: "15m" }, isCompleted: false },
            { name: "the last wave is empty", tab: { shards: 0, wave: null }, isCompleted: true },
            { name: "the page has no shard panel", tab: { shards: null }, isCompleted: true },
            { name: "the girl is won", girl: { shards: 100 }, isCompleted: true },
            { name: "the girl is on no troll", girl: { source: { name: "event_dm" } }, isCompleted: false },
        ])("is completed=$isCompleted when $name", async ({ tab, girl, isCompleted }) => {
            showEventTab(tab);
            setGirl(girl);

            await loadScript().parse();

            expect(storedEntry().isCompleted).toBe(isCompleted);
        });

        it.each([
            { name: "without event data", data: undefined },
            { name: "with an empty list of girls", data: { girls: [] } },
        ])("is completed $name", async ({ data }) => {
            showEventTab();
            setEventData(data);

            await loadScript().parse();

            expect(storedEntry().isCompleted).toBe(true);
            expect(storedGirls()).toEqual([]);
        });

        it("is not written when the event data has no girls", async () => {
            showEventTab();
            setEventData({});

            await expect(loadScript().parse()).rejects.toThrow(TypeError);

            expect(storedEntry()).toBeUndefined();
        });
    });

    describe("the girl to fight for", () => {
        it("is stored with her troll and the end of the event", async () => {
            showEventTab({ countdown: "2h 30m" });

            await loadScript().parse();

            const girl = {
                girl_id: 1, troll_id: 4, shards: 74, seconds_before_end: NOW + 9000000, is_mythic: true,
                name: "Girl", event_id: EVENT_ID,
            };
            expect(storedGirls()).toEqual([girl]);
            expect(JSON.parse(sessionStorage.getItem(MYTHIC_GIRL)!)).toEqual(girl);
        });

        it.each<{ name: string; tab?: EventTabOptions; girl?: object }>([
            { name: "the wave is empty", tab: { shards: 0 } },
            { name: "the page has no shard panel", tab: { shards: null } },
            { name: "she is won", girl: { shards: 100 } },
            { name: "she is on no troll", girl: { source: { name: "event_dm" } } },
            { name: "her troll is not available", girl: { source: { ...TROLL_SOURCE, anchor_source: { ...TROLL_SOURCE.anchor_source, disabled: true } } } },
        ])("is not stored when $name", async ({ tab, girl }) => {
            showEventTab(tab);
            setGirl(girl);

            await loadScript().parse();

            expect(storedGirls()).toEqual([]);
            expect(sessionStorage.getItem(MYTHIC_GIRL)).toBeNull();
        });

        it.each([
            { isWanted: "true", isOwned: false, count: 1 },
            { isWanted: "true", isOwned: true, count: 0 },
            { isWanted: "false", isOwned: false, count: 0 },
        ])("once won: skins wanted=$isWanted, skin owned=$isOwned stores $count", async ({ isWanted, isOwned, count }) => {
            localStorage.setItem(GIRL_SKINS, isWanted);
            showEventTab();
            setGirl({ shards: 100, ...makeSkin(isOwned) });

            await loadScript().parse();

            expect(storedGirls()).toHaveLength(count);
            expect(storedEntry().isCompleted).toBe(count === 0);
        });
    });

    // An expired wave timer sends the script to the event page. The visit has to
    // end that state whatever the page shows, or the page is loaded again on
    // every tick (#1962).
    describe("the timer of the next wave", () => {
        it.each<{ name: string; tab: EventTabOptions; girl?: object; secondsLeft: number }>([
            { name: "takes the countdown of the page", tab: { shards: 0, wave: "15m" }, secondsLeft: 900 },
            { name: "runs while the wave is on as well", tab: { shards: 20, wave: "15m" }, secondsLeft: 900 },
            { name: "runs a minute when the page has counted down to 0", tab: { shards: 0, wave: "0s" }, secondsLeft: 60 },
            { name: "is gone when no wave follows", tab: { shards: 20, wave: null }, secondsLeft: 0 },
            { name: "is gone without the shard panel", tab: { shards: null }, secondsLeft: 0 },
            { name: "is gone when the girl is won", tab: { shards: 20 }, girl: { shards: 100 }, secondsLeft: 0 },
        ])("$name", async ({ tab, girl, secondsLeft }) => {
            showEventTab(tab);
            setGirl(girl);
            const { parse, timers } = loadScript();
            timers.setTimer(WAVE, -10);

            await parse();

            expect(timers.checkTimerMustExist(WAVE)).toBe(false);
            expect(timers.getSecondsLeft(WAVE)).toBe(secondsLeft);
        });

        it("is gone when the event data has no girls", async () => {
            showEventTab();
            setEventData({});
            const { parse, timers } = loadScript();
            timers.setTimer(WAVE, -10);

            await expect(parse()).rejects.toThrow(TypeError);

            expect(timers.getTimer(WAVE)).toBe(-1);
        });

        it("makes a visit due once it has run out", () => {
            showHome();
            register();
            const { isVisitDue, isParseReady, timers } = loadScript();
            timers.setTimer(WAVE, 600);
            expect(isVisitDue()).toBe(false);
            expect(isParseReady()).toBe(false);

            timers.setTimer(WAVE, -10);

            expect(isVisitDue()).toBe(true);
            expect(isParseReady()).toBe(true);
        });
    });

    describe("with the switch off", () => {
        beforeEach(() => localStorage.setItem(ENABLED, "false"));

        it("is known but not worth a visit", () => {
            expect(loadScript().getEvent()).toMatchObject({ eventTypeKnown: true, eventType: "mythic", isPlusEventMythic: false, isEnabled: false });
        });

        it("is not read from the open page", async () => {
            showEventTab();

            await loadScript().parse();

            expect(storedEntry()).toBeUndefined();
            expect(storedGirls()).toEqual([]);
        });

        it("leaves the event list with the next cleanup, and its timers with it", () => {
            register();
            const { clearEventData, timers } = loadScript();
            timers.setTimer(WAVE, 600);
            timers.setTimer(END, 600);

            clearEventData();

            expect(storedEntry()).toBeUndefined();
            expect(timers.getTimer(WAVE)).toBe(-1);
            expect(timers.getTimer(END)).toBe(-1);
        });
    });

    it("is worth a visit and stays in the list with the switch on", () => {
        register();
        const { getEvent, clearEventData } = loadScript();

        expect(getEvent()).toMatchObject({ isPlusEventMythic: true, isEnabled: true });
        clearEventData();

        expect(storedEntry()).toBeDefined();
    });

    it("shows the next wave in the status panel while its timer is set", () => {
        localStorage.setItem(PREFIX + "Setting_showInfo", "true");
        showHome();
        const { renderRows, timers } = loadScript();
        expect(renderRows()).toEqual([]);

        timers.setTimer(WAVE, 600);

        expect(renderRows()).toHaveLength(1);
    });
});
