import { MockHelper } from "../../testHelpers/MockHelpers";
import { loadTeamScript, openTeamPopup, type TeamPageGirl } from "../../testHelpers/TeamPages";

// "Level-up team" of the team popup: who is in the run, what the run keeps for
// the girl pages, and where it begins. The run itself is in features/girlPage.

const PREFIX = "HHAuto_";
const NOW = Date.UTC(2026, 0, 10, 12);
const MONEY = 1_234_567;

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "availableGirls", "teamGirls"];
const saved: Record<string, unknown> = {};

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const readStored = (key: string) => sessionStorage.getItem(PREFIX + key);
const readStoredJson = (key: string) => JSON.parse(readStored(key) ?? "null");

const restoreLocation = MockHelper.snapshotLocation();

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    jest.spyOn(console, "log").mockImplementation(() => {});
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => {});
    localStorage.clear();
    sessionStorage.clear();
    GAME_KEYS.forEach((key) => { saved[key] = game[key]; });
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {}, currencies: { soft_currency: MONEY } },
    };
    loadTeamScript();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("click");
    GAME_KEYS.forEach((key) => { game[key] = saved[key]; });
    document.body.innerHTML = "";
    restoreLocation();
});

const girl = (id: number, level: number, graded: number, grades = 5): TeamPageGirl =>
    ({ id, rarity: "legendary", grades, level, graded });

const FINISHED = girl(1001, 750, 5);
const LACKS_LEVELS = girl(1002, 749, 5);
const LACKS_GRADES = girl(1003, 750, 2, 3);
const LACKS_BOTH = girl(1004, 1, 0, 1);

const launch = () => { $("#hhTsLevelUp").trigger("click"); };
const readNote = () => $("#hhTsLevelUpState").text();

function expectNoRun(): void {
    expect(readStored("Temp_haremGirlMode")).toBeNull();
    expect(readStored("Temp_haremTeam")).toBeNull();
    expect(readStored("Temp_LastPageCalled")).toBeNull();
    expect(readStored("Temp_autoLoop")).not.toBe("false");
}

describe("Level-up team", () => {
    it("takes the girls that lack grades or levels, in the order of the hexagons", () => {
        openTeamPopup([LACKS_BOTH, FINISHED, LACKS_GRADES, LACKS_LEVELS]);
        launch();
        const team = readStoredJson("Temp_haremTeam");
        expect(team.girlIds).toEqual([1004, 1003, 1002]);
        expect(team.team).toEqual([{ id_girl: 1004 }, { id_girl: 1003 }, { id_girl: 1002 }]);
        expect(readNote()).toBe("");
    });

    it("keeps for the girl pages what the run is to do", () => {
        openTeamPopup([LACKS_BOTH]);
        launch();
        expect(readStored("Temp_haremGirlActions")).toBe("levelup");
        expect(readStored("Temp_haremGirlMode")).toBe("team");
        expect(readStored("Temp_haremGirlPayLast")).toBe("true");
        expect(readStored("Temp_haremMoneyOnStart")).toBe(String(MONEY));
        expect(readStored("Temp_lastActionPerformed")).toBe("haremGirl");
        expect(readStored("Temp_autoLoop")).toBe("false");
    });

    it("begins on the affection tab of the first girl that lacks something", () => {
        const log = jest.spyOn(console, "log");
        openTeamPopup([FINISHED, LACKS_LEVELS, LACKS_BOTH]);
        launch();
        expect(readStoredJson("Temp_LastPageCalled").page).toBe("/girl/1002");
        expect(log.mock.calls.flat().join("\n")).toContain("/girl/1002?resource=affection");
    });

    it("says so when every girl is fully developed, and starts nothing", () => {
        openTeamPopup([FINISHED]);
        launch();
        expect(readNote()).toBe("Every girl in the hexagons is fully developed.");
        expectNoRun();
    });

    it("leaves out a girl the page does not list", () => {
        openTeamPopup([LACKS_BOTH, LACKS_LEVELS]);
        game.availableGirls = (game.availableGirls as { id_girl: number }[]).filter(({ id_girl }) => id_girl !== 1004);
        launch();
        expect(readStoredJson("Temp_haremTeam").girlIds).toEqual([1002]);
    });

    it("starts nothing on a page without its list of girls", () => {
        openTeamPopup([LACKS_BOTH]);
        delete game.availableGirls;
        launch();
        expectNoRun();
    });

    it("counts the launch as work on the team", async () => {
        openTeamPopup([LACKS_BOTH]);
        await pass(60_000);
        launch();
        expect(readStoredJson("Temp_workPause")).toMatchObject({ zone: "team", since: NOW, lastActivity: NOW + 60_000 });
    });
});
