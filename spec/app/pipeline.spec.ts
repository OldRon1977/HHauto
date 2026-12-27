import "../../src/config/HHStoredVars";
import { pipeline } from "../../src/app/pipeline";
import { MockHelper } from "../testHelpers/MockHelpers";
import { loadBlock } from "../testHelpers/PipelineBlock";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

const indexOf = (id: string) => pipeline.findIndex(({ name }) => name === id);

describe("The order of the pipeline", () => {
    it("names every block once", () => {
        const names = pipeline.map(({ name }) => name);
        expect(new Set(names).size).toBe(names.length);
    });

    it.each([
        { earlier: "handleEventParsing", later: "handleShop" },
        { earlier: "handleShop", later: "handleLeague" },
        { earlier: "handleEventParsing", later: "handleLeague" },
        // #1740: the troll block stands before the one for any battle page.
        { earlier: "handleTrollBattle", later: "handleGenericBattle" },
        { earlier: "handleEventParsing", later: "handleSultryMysteries" },
        { earlier: "handleSultryMysteries", later: "handleGoHome" },
    ])("has $earlier before $later", ({ earlier, later }) => {
        expect(indexOf(earlier)).toBeGreaterThanOrEqual(0);
        expect(indexOf(later)).toBeGreaterThanOrEqual(0);
        expect(indexOf(earlier)).toBeLessThan(indexOf(later));
    });
});

describe("missions and the quest page", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem("HHAuto_Setting_autoMission", "true");
        sessionStorage.setItem("HHAuto_Temp_autoLoop", "true");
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

    it.each([
        { page: "quest", quest: "true", sideQuest: "false", isReady: false },
        { page: "quest", quest: "false", sideQuest: "true", isReady: false },
        { page: "side-quests", quest: "true", sideQuest: "false", isReady: false },
        { page: "side-quests", quest: "false", sideQuest: "true", isReady: false },
        { page: "home", quest: "true", sideQuest: "true", isReady: true },
        { page: "quest", quest: "false", sideQuest: "false", isReady: true },
    ])("on $page with quests $quest and side quests $sideQuest: ready is $isReady", ({ page, quest, sideQuest, isReady }) => {
        localStorage.setItem("HHAuto_Setting_autoQuest", quest);
        localStorage.setItem("HHAuto_Setting_autoSideQuest", sideQuest);
        expect(loadBlock("handleMissions").isReady({ currentPage: page })).toBe(isReady);
    });
});
