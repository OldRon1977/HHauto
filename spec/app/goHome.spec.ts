import { MockHelper } from "../testHelpers/MockHelpers";
import { loadBlock, readNavigation } from "../testHelpers/PipelineBlock";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const LAST_PAGE = "HHAuto_Temp_LastPageCalled";

const setAutoLoop = (value: string) => sessionStorage.setItem("HHAuto_Temp_autoLoop", value);
/** What the start of the script stores after a navigation: the page it finds itself on. */
const storeLastPage = (page: string, ageMs: number) =>
    sessionStorage.setItem(LAST_PAGE, JSON.stringify({ page, dateTime: NOW - ageMs }));

describe("The way home at the end of the actions", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay: 300 ms before a navigation.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setAutoLoop("true");
        MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
        MockHelper.mockPage("shop");
        MockHelper.mockGameGlobals({ heroLevel: 500 });
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        restoreLocation();
    });

    it.each([
        { title: "10 s after the script came here", ageMs: 10_000, isDue: false },
        { title: "later than that", ageMs: 10_001, isDue: true },
    ])("$title: due is $isDue", ({ ageMs, isDue }) => {
        storeLastPage("shop", ageMs);
        expect(loadBlock("handleGoHome").isReady({ currentPage: "shop" })).toBe(isDue);
    });

    it("leaves a page alone that the player has opened", () => {
        expect(loadBlock("handleGoHome").isReady({ currentPage: "shop" })).toBe(false);
        storeLastPage("activities", 60_000);
        expect(loadBlock("handleGoHome").isReady({ currentPage: "shop" })).toBe(false);
    });

    it("is not due on the home page", () => {
        storeLastPage("home", 60_000);
        expect(loadBlock("handleGoHome").isReady({ currentPage: "home" })).toBe(false);
    });

    it("leaves a page without a name, as nothing stored stands for it", () => {
        expect(loadBlock("handleGoHome").isReady({ currentPage: "" })).toBe(true);
    });

    it("asks for a free slot, but neither for the last action nor for the loop", () => {
        storeLastPage("shop", 60_000);
        setAutoLoop("false");
        expect(loadBlock("handleGoHome").isReady({ currentPage: "shop", busy: true })).toBe(false);
        expect(loadBlock("handleGoHome").isReady({
            currentPage: "shop", lastActionPerformed: "troll", canCollectCompetitionActive: false,
        })).toBe(true);
    });

    it("goes home and is busy, without touching the last action", async () => {
        storeLastPage("shop", 60_000);
        expect(await loadBlock("handleGoHome").run({ currentPage: "shop", lastActionPerformed: "troll" }))
            .toEqual({ isOk: true, isBusy: true, lastAction: "troll" });
        expect(readNavigation()).toBe("/home.html in 300ms");
    });

    // Otherwise the block would try again on every tick.
    it("forgets the last page even when another navigation is under way", async () => {
        storeLastPage("shop", 60_000);
        const block = loadBlock("handleGoHome");
        await block.run({ currentPage: "shop" });
        storeLastPage("shop", 60_000);
        expect((await block.run({ currentPage: "shop" })).isBusy).toBe(false);
        expect(sessionStorage.getItem(LAST_PAGE)).toBeNull();
    });
});
