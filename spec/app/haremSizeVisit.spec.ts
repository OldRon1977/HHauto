import { MockHelper } from "../testHelpers/MockHelpers";
import { loadBlock, readNavigation } from "../testHelpers/PipelineBlock";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const HOUR_MS = 3_600_000;
const WEEK_MS = 604_800_000;

const setAutoLoop = (value: string) => sessionStorage.setItem("HHAuto_Temp_autoLoop", value);
const storeHaremSize = (count: number, ageMs: number) =>
    localStorage.setItem("HHAuto_Temp_HaremSize", JSON.stringify({ count, count_date: NOW - ageMs }));

describe("The visit that counts the girls", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay: 300 ms before a navigation.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setAutoLoop("true");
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

    // Places of power and the Path of Attraction open at ten girls. On the
    // weekly rhythm a young account would wait a week for both.
    it.each([
        { count: 9, ageMs: HOUR_MS, isDue: false },
        { count: 9, ageMs: HOUR_MS + 1, isDue: true },
        { count: 10, ageMs: HOUR_MS + 1, isDue: false },
        { count: 10, ageMs: WEEK_MS, isDue: false },
        { count: 10, ageMs: WEEK_MS + 1, isDue: true },
    ])("$count girls counted $ageMs ms ago: due is $isDue", ({ count, ageMs, isDue }) => {
        storeHaremSize(count, ageMs);
        expect(loadBlock("handleHaremSize").isReady()).toBe(isDue);
    });

    it("is due when the girls were never counted", () => {
        expect(loadBlock("handleHaremSize").isReady()).toBe(true);
    });

    it.each([
        { title: "the slot is taken", changes: { busy: true } },
        { title: "another action goes on", changes: { lastActionPerformed: "troll" } },
        { title: "the waifu page is open", changes: { currentPage: "waifu" } },
        { title: "the team page is open", changes: { currentPage: "edit-team" } },
    ])("waits while $title", ({ changes }) => {
        expect(loadBlock("handleHaremSize").isReady(changes)).toBe(false);
    });

    it("waits while the loop is off, but not for a competition", () => {
        expect(loadBlock("handleHaremSize").isReady({ canCollectCompetitionActive: false })).toBe(true);
        setAutoLoop("false");
        expect(loadBlock("handleHaremSize").isReady()).toBe(false);
    });

    it("goes to the waifu page and is busy, without naming a last action", async () => {
        const block = loadBlock("handleHaremSize");
        expect(await block.run()).toEqual({ isOk: true, isBusy: true, lastAction: "none" });
        expect(readNavigation()).toBe("/waifu.html in 300ms");
        // The first navigation has not left the page yet.
        expect(await block.run()).toEqual({ isOk: true, isBusy: false, lastAction: "none" });
    });
});
