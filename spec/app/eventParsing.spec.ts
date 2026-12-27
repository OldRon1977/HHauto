import { MockHelper } from "../testHelpers/MockHelpers";
import { loadBlock, readNavigation } from "../testHelpers/PipelineBlock";

// Which event is due is in the specs of the events and of mechanics/eventRegistry.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const HOUR_MS = 3_600_000;

const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const makeEntry = (id: string, nextRefresh: number) =>
    ({ id, type: "event", seconds_before_end: NOW + 24 * HOUR_MS, next_refresh: nextRefresh, isCompleted: false });
const register = (...entries: { id: string }[]) =>
    setTemp("eventsList", JSON.stringify(Object.fromEntries(entries.map((entry) => [entry.id, entry]))));

const DUE = makeEntry("event_1", NOW - 1);
const FRESH = makeEntry("event_2", NOW + HOUR_MS);

describe("The visit to an event page", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay: 300 ms before a navigation.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockGameGlobals({ heroLevel: 500 });
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("is due for a listed event whose refresh has passed", () => {
        register(FRESH, DUE);
        expect(loadBlock("handleEventParsing").isReady()).toBe(true);
    });

    it("is not due without events or for a fresh one, even if the page shows it (#1673)", () => {
        expect(loadBlock("handleEventParsing").isReady()).toBe(false);
        register(FRESH);
        expect(loadBlock("handleEventParsing").isReady({ eventIDs: ["event_2"] })).toBe(false);
    });

    it("is due for an event the page shows and the list does not know: the first visit", () => {
        register(FRESH);
        expect(loadBlock("handleEventParsing").isReady({ eventIDs: ["event_2", "mythic_event_3"] })).toBe(true);
    });

    // Going there on every tick kept the script between event.html and leagues.html.
    it("waits while the troll fight waits for energy (#1700, #1708)", () => {
        register(DUE);
        setTemp("trollWaitForEnergy", "true");
        expect(loadBlock("handleEventParsing").isReady()).toBe(false);
        setTemp("trollWaitForEnergy", "false");
        expect(loadBlock("handleEventParsing").isReady()).toBe(true);
    });

    it("asks neither for a free slot nor for the last action nor for the loop", () => {
        register(DUE);
        setTemp("autoLoop", "false");
        expect(loadBlock("handleEventParsing").isReady({
            busy: true, lastActionPerformed: "troll", canCollectCompetitionActive: false,
        })).toBe(true);
    });

    it("goes to the due event before the one the page shows", async () => {
        register(FRESH, DUE);
        await loadBlock("handleEventParsing").run({ eventIDs: ["mythic_event_3"] });
        expect(readNavigation()).toBe("/event.html?tab=event_1 in 300ms");
    });

    it("goes to the one the page shows when none is due", async () => {
        register(FRESH);
        await loadBlock("handleEventParsing").run({ eventIDs: ["event_2", "mythic_event_3"] });
        expect(readNavigation()).toBe("/event.html?tab=mythic_event_3 in 300ms");
    });

    it("stays when nothing is left to visit", async () => {
        expect((await loadBlock("handleEventParsing").run()).isOk).toBe(true);
        expect(readNavigation()).toBeNull();
    });

    it.each([true, false])("leaves busy at %s and the last action as it was", async (busy) => {
        register(DUE);
        expect(await loadBlock("handleEventParsing").run({ busy, lastActionPerformed: "troll" }))
            .toEqual({ isOk: true, isBusy: busy, lastAction: "troll" });
    });
});
