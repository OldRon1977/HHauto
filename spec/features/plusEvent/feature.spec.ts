import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The regular event through its callers: the event parser, the event's "worth a
// visit" answer and the block that opens event pages. The order of the stored
// girls is in spec/mechanics/eventGirls.spec.ts.

const PREFIX = "HHAuto_";
const EVENT_ID = "event_307";
const ENABLED = PREFIX + "Setting_plusEvent";
const COLLECT_CHEST = PREFIX + "Setting_collectEventChest";
const GIRL_SKINS = PREFIX + "Setting_plusGirlSkins";
const TROLL_ORDER = PREFIX + "Setting_eventTrollOrder";
const EVENTS = PREFIX + "Temp_eventsList";
const TROLL_GIRLS = PREFIX + "Temp_eventsGirlz";
const CHAMPION_GIRLS = PREFIX + "Temp_autoChampsEventGirls";
const GIRL_TO_FIGHT = PREFIX + "Temp_eventGirl";
const END = "eventGoing";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

interface EventTabOptions {
    countdown?: string | null;
    chest?: "ready" | "disabled" | "none";
}

/** Shows the tab of the event and returns the spy on the button of the chest. */
function showEventTab({ countdown = "2h 30m", chest = "none" }: EventTabOptions = {}) {
    const timer = countdown === null ? "" : `<div class="timer"><span rel="expires">${countdown}</span></div>`;
    const button = chest === "none" ? "" : `<button id="extra-rewards-claim-btn" ${chest === "disabled" ? "disabled" : ""}></button>`;
    MockHelper.mockPage("event", `<div id="contains_all"><div id="events">
        <div class="events-list"><a class="event-title active" href="/event.html?tab=${EVENT_ID}">Event Name</a></div>
        <div class="nc-panel">${timer}${button}</div>
    </div></div>`);
    const onChestClick = jest.fn();
    // Bound with jQuery: a native listener never hears of a click on a disabled button.
    $("#extra-rewards-claim-btn").on("click", onChestClick);
    return onChestClick;
}

const showHome = () => MockHelper.mockPage("home", `<div id="contains_all"><div id="homepage"></div></div>`);

const atTroll = (id: number, disabled = false) =>
    ({ name: "event_troll", anchor_source: { url: `/troll-pre-battle.html?id_opponent=${id}`, disabled } });
const atChampion = (id: number, disabled = false) =>
    ({ name: "event_champion_girl", anchor_source: { url: `/champions/${id}`, disabled } });
const makeSkin = (isOwned: boolean) => ({ preview: { grade_skins_data: [{ is_released: true, is_owned: isOwned }] } });

const setEventData = (data: object | undefined) => {
    unsafeWindow.event_data = data as typeof unsafeWindow.event_data;
};
/** One girl per argument, with the ids 1, 2, ...; troll 4 unless a source is given. */
const setGirls = (...girls: object[]) => setEventData({
    girls: girls.map((changes, index) => ({ id_girl: index + 1, name: `Girl ${index + 1}`, shards: 74, source: atTroll(4), ...changes })),
});

function loadScript() {
    jest.resetModules();
    require("../../../src/config/HHStoredVars");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const { EventModule } = require("../../../src/Module/Events/EventModule") as typeof import("../../../src/Module/Events/EventModule");
    const { pipeline } = require("../../../src/Service/Pipeline.config") as typeof import("../../../src/Service/Pipeline.config");
    const context = { busy: false, currentPower: 0, eventIDs: [], bossBangEventIDs: [], currentPage: "home" } as unknown as AutoLoopContext;
    return {
        timers,
        parse: () => EventModule.parseEventPage(),
        getEvent: () => EventModule.getEvent(EVENT_ID),
        clearEventData: () => EventModule.clearEventData("event_1"),
        isParseReady: () => pipeline.find(({ name }) => name === "handleEventParsing")!.precondition(context),
    };
}

describe("Regular event", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    const stored = (key: string) => JSON.parse(sessionStorage.getItem(key) ?? "null");
    const storedEntry = () => stored(EVENTS)?.[EVENT_ID];
    const register = (changes: object = {}) => sessionStorage.setItem(EVENTS, JSON.stringify({
        [EVENT_ID]: {
            id: EVENT_ID, type: "event", seconds_before_end: NOW + 86400000, next_refresh: NOW + 3600000,
            isCompleted: false, ...changes,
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
        localStorage.setItem(TROLL_ORDER, "5;4");
        unsafeWindow.current_event = undefined;
        setGirls({});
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
                type: "event",
                seconds_before_end: NOW + 9000000,
                next_refresh: NOW + 3800000,
                isCompleted: false,
            });
        });

        it("lasts until the next visit when the page has no countdown", async () => {
            showEventTab({ countdown: null });
            const { parse, timers } = loadScript();

            await parse();

            expect(timers.getSecondsLeft(END)).toBe(3800);
            expect(storedEntry().seconds_before_end).toBe(NOW + 960000);
        });

        it.each<{ name: string; girls: object[]; isCompleted: boolean }>([
            { name: "a girl is left at a troll", girls: [{}], isCompleted: false },
            { name: "a girl is left at a champion", girls: [{ source: atChampion(3) }], isCompleted: false },
            { name: "a girl is left that is neither at a troll nor at a champion", girls: [{ source: { name: "event_dm" } }], isCompleted: false },
            { name: "one of two girls is left", girls: [{}, { shards: 100 }], isCompleted: false },
            { name: "every girl is won", girls: [{ shards: 100 }, { shards: 100 }], isCompleted: true },
            { name: "the event has no girl", girls: [], isCompleted: true },
        ])("is completed=$isCompleted when $name", async ({ girls, isCompleted }) => {
            showEventTab();
            setGirls(...girls);

            await loadScript().parse();

            expect(storedEntry().isCompleted).toBe(isCompleted);
        });

        it("is completed without event data", async () => {
            showEventTab();
            setEventData(undefined);

            await loadScript().parse();

            expect(storedEntry().isCompleted).toBe(true);
        });

        it("is not written when the event data has no girls", async () => {
            showEventTab();
            setEventData({});

            await expect(loadScript().parse()).rejects.toThrow(TypeError);

            expect(storedEntry()).toBeUndefined();
        });
    });

    describe("the girls to fight for", () => {
        it("are stored with their troll or champion and the end of the event", async () => {
            showEventTab({ countdown: "2h 30m" });
            setGirls({ source: atChampion(3) }, { source: atTroll(4) });

            await loadScript().parse();

            const common = { shards: 74, seconds_before_end: NOW + 9000000, is_mythic: false, event_id: EVENT_ID };
            const girlAtTroll = { ...common, girl_id: 2, name: "Girl 2", troll_id: 4 };
            expect(stored(TROLL_GIRLS)).toEqual([girlAtTroll]);
            expect(stored(GIRL_TO_FIGHT)).toEqual(girlAtTroll);
            expect(stored(CHAMPION_GIRLS)).toEqual([{ ...common, girl_id: 1, name: "Girl 1", champ_id: 3 }]);
        });

        it("keep the order of the page at the champions", async () => {
            showEventTab();
            setGirls({ source: atChampion(6) }, { source: atChampion(2) });

            await loadScript().parse();

            expect(stored(CHAMPION_GIRLS).map((girl: { champ_id: number }) => girl.champ_id)).toEqual([6, 2]);
            expect(stored(TROLL_GIRLS)).toBeNull();
        });

        it.each<{ name: string; girl: object }>([
            { name: "she is won", girl: { shards: 100 } },
            { name: "she is won at a champion", girl: { shards: 100, source: atChampion(3) } },
            { name: "she is at neither", girl: { source: { name: "event_dm" } } },
            { name: "her troll is not available", girl: { source: atTroll(4, true) } },
            { name: "her champion is not available", girl: { source: atChampion(3, true) } },
        ])("leave a girl out when $name", async ({ girl }) => {
            showEventTab();
            setGirls(girl);

            await loadScript().parse();

            expect(stored(TROLL_GIRLS)).toBeNull();
            expect(stored(CHAMPION_GIRLS)).toBeNull();
            expect(stored(GIRL_TO_FIGHT)).toBeNull();
        });

        it.each([
            { isWanted: "true", isOwned: false, count: 1 },
            { isWanted: "true", isOwned: true, count: 0 },
            { isWanted: "false", isOwned: false, count: 0 },
        ])("once won: skins wanted=$isWanted, skin owned=$isOwned stores $count", async ({ isWanted, isOwned, count }) => {
            localStorage.setItem(GIRL_SKINS, isWanted);
            showEventTab();
            setGirls({ shards: 100, ...makeSkin(isOwned) });

            await loadScript().parse();

            expect(stored(TROLL_GIRLS) ?? []).toHaveLength(count);
            expect(storedEntry().isCompleted).toBe(count === 0);
        });
    });

    describe("the event chest", () => {
        it.each<{ name: string; isEnabled: string | null; girl: object; chest: EventTabOptions["chest"]; clicks: number }>([
            { name: "is collected once every girl is won", isEnabled: "true", girl: { shards: 100 }, chest: "ready", clicks: 1 },
            { name: "stays while a girl is left", isEnabled: "true", girl: {}, chest: "ready", clicks: 0 },
            { name: "stays while its button is disabled", isEnabled: "true", girl: { shards: 100 }, chest: "disabled", clicks: 0 },
            { name: "stays with the switch off", isEnabled: "false", girl: { shards: 100 }, chest: "ready", clicks: 0 },
            { name: "stays by default", isEnabled: null, girl: { shards: 100 }, chest: "ready", clicks: 0 },
        ])("$name", async ({ isEnabled, girl, chest, clicks }) => {
            if (isEnabled !== null) localStorage.setItem(COLLECT_CHEST, isEnabled);
            const onChestClick = showEventTab({ chest });
            setGirls(girl);

            await loadScript().parse();

            expect(onChestClick).toHaveBeenCalledTimes(clicks);
        });

        it("can be missing on the page", async () => {
            localStorage.setItem(COLLECT_CHEST, "true");
            showEventTab({ chest: "none" });
            setGirls({ shards: 100 });

            await loadScript().parse();

            expect(storedEntry().isCompleted).toBe(true);
        });
    });

    it("is due for another visit once its refresh time has passed", () => {
        showHome();
        register();
        expect(loadScript().isParseReady()).toBe(false);

        register({ next_refresh: NOW - 1000 });

        expect(loadScript().isParseReady()).toBe(true);
    });

    describe("with the switch off", () => {
        beforeEach(() => localStorage.setItem(ENABLED, "false"));

        it("is known but not worth a visit", () => {
            expect(loadScript().getEvent()).toMatchObject({ eventTypeKnown: true, eventType: "event", isPlusEvent: false, isEnabled: false });
        });

        it("is not read from the open page", async () => {
            localStorage.setItem(COLLECT_CHEST, "true");
            const onChestClick = showEventTab({ chest: "ready" });
            setGirls({ shards: 100 }, {});

            await loadScript().parse();

            expect(storedEntry()).toBeUndefined();
            expect(stored(TROLL_GIRLS)).toBeNull();
            expect(onChestClick).not.toHaveBeenCalled();
        });

        it("leaves the event list with the next cleanup, and its timer with it", () => {
            register();
            const { clearEventData, timers } = loadScript();
            timers.setTimer(END, 600);

            clearEventData();

            expect(storedEntry()).toBeUndefined();
            expect(timers.getTimer(END)).toBe(-1);
        });
    });

    it("is worth a visit and stays in the list with the switch on", () => {
        register();
        const { getEvent, clearEventData, timers } = loadScript();
        timers.setTimer(END, 600);

        expect(getEvent()).toMatchObject({ isPlusEvent: true, isPlusEventMythic: false, isEnabled: true });
        clearEventData();

        expect(storedEntry()).toBeDefined();
        expect(timers.getSecondsLeft(END)).toBe(600);
    });
});
