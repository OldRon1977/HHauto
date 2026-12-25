import { HHStoredVarPrefixKey } from "../../src/config/HHStoredVars";
import { getSecondsLeft, setTimers } from "../../src/core/timers/timers";
import { EventModule } from "../../src/Module/Events/EventModule";
import { MockHelper } from "../testHelpers/MockHelpers";

const CONTESTS = [
    { name: "Cumback Contest", eventId: "cumback_contest_1", type: "cumback", timer: "eventCumbackGoing" },
    { name: "Kinky Cumpetition", eventId: "kinky_event_1", type: "kinky", timer: "eventKinkyCumpetitionGoing" },
] as const;

describe.each(CONTESTS)("$name", (contest) => {
    const restoreLocation = MockHelper.snapshotLocation();
    const LIST = HHStoredVarPrefixKey + "Temp_eventsList";
    const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

    function showEventTab(timeToEnd?: string) {
        const countdown = timeToEnd === undefined ? ''
            : `<div class="nc-panel"><div class="timer"><span rel="expires">${timeToEnd}</span></div></div>`;
        MockHelper.mockPage("event", `<div id="contains_all"><div id="events"><div class="events-list">
            <a class="event-title active" href="/event.html?tab=${contest.eventId}">Event Name</a>
        </div>${countdown}</div></div>`);
    }

    const setEventData = (...shards: number[]) => {
        unsafeWindow.event_data = { girls: shards.map((n) => ({ shards: n })) } as unknown as typeof unsafeWindow.event_data;
    };

    const storedEntry = () => JSON.parse(sessionStorage.getItem(LIST) ?? "{}")[contest.eventId];

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // randomInterval(3600, 4000) = floor(0.5 * 401 + 3600) = 3800
        // randomInterval(900, 1020) = floor(0.5 * 121 + 900) = 960
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        localStorage.clear();
        sessionStorage.clear();
        setTimers({});
        unsafeWindow.event_data = undefined;
        unsafeWindow.current_event = undefined;
        MockHelper.mockDomain("www.hentaiheroes.com", "event.html", `tab=${contest.eventId}`);
        showEventTab("2h 30m");
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        unsafeWindow.event_data = undefined;
        restoreLocation();
    });

    it("takes the end of the event from the countdown", async () => {
        await EventModule.parseEventPage();

        // 2 * 3600 + 30 * 60 = 9000
        expect(getSecondsLeft(contest.timer)).toBe(9000);
        expect(storedEntry()).toEqual({
            id: contest.eventId,
            type: contest.type,
            seconds_before_end: NOW + 9000000,
            next_refresh: NOW + 3800000,
            isCompleted: true,
        });
    });

    it("runs the timer to the next visit on a tab without a countdown", async () => {
        showEventTab();

        await EventModule.parseEventPage();

        expect(getSecondsLeft(contest.timer)).toBe(3800);
        // 960 s, between 15 and 17 minutes
        expect(storedEntry().seconds_before_end).toBe(NOW + 960000);
        expect(storedEntry().next_refresh).toBe(NOW + 3800000);
    });

    it.each([
        { shards: [100, 99], isCompleted: false },
        { shards: [0], isCompleted: false },
        { shards: [100, 100], isCompleted: true },
    ])("is completed=$isCompleted with girls at $shards shards", async ({ shards, isCompleted }) => {
        setEventData(...shards);

        await EventModule.parseEventPage();

        expect(storedEntry().isCompleted).toBe(isCompleted);
    });

    it("is completed without event data", async () => {
        await EventModule.parseEventPage();

        expect(storedEntry().isCompleted).toBe(true);
    });

    it("rejects event data without girls and lists nothing", async () => {
        unsafeWindow.event_data = {} as unknown as typeof unsafeWindow.event_data;

        await expect(EventModule.parseEventPage()).rejects.toThrow(TypeError);

        expect(storedEntry()).toBeUndefined();
    });
});
