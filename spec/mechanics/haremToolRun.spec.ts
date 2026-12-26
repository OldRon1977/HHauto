import type { AutoLoopContext } from "../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../testHelpers/MockHelpers";

// What a run of the harem tools leaves in the storage, asked through the page
// handler: the home page ends a run the player walked away from.

const TEMP = "HHAuto_Temp_";

/** A run over a list or a team, with everything the tools may store for it. */
const RUN = {
    haremGirlActions: "affection",
    haremGirlMode: "team",
    haremGirlEnd: "true",
    haremGirlPayLast: "true",
    haremGirlLimit: "350",
    haremMoneyOnStart: "9000000",
    haremTeam: `{"team":[{"id_girl":11}],"girlIds":[11]}`,
    haremTeamScrolls: `{"mythic":{"11":4}}`,
    haremTeamSettings: `{"moneyToKeep":"500000000","resetMythicGirls":true}`,
};

const setTemp = (name: string, value: string) => sessionStorage.setItem(TEMP + name, value);
const readTemp = (name: string) => sessionStorage.getItem(TEMP + name);
const readRun = () => Object.keys(RUN).filter((name) => readTemp(name) !== null);

function storeRun() {
    Object.entries(RUN).forEach(([name, value]) => setTemp(name, value));
    setTemp("lastActionPerformed", "haremGirl");
    setTemp("autoLoop", "false");
}

// The home page ends a run once per page load, so each test loads the script anew.
function loadPage() {
    jest.resetModules();
    require("../../src/config/HHStoredVars");
    const { handlePageSpecific } = require("../../src/Service/AutoLoopPageHandlers") as typeof import("../../src/Service/AutoLoopPageHandlers");
    return (page: string) =>
        handlePageSpecific({ currentPage: page, lastActionPerformed: "none" } as unknown as AutoLoopContext);
}

describe("a run of the harem tools", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockHeroLevel(500);
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home", "");
        storeRun();
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("ends on the home page: nothing of it is left and the loop goes on", async () => {
        await loadPage()("home");

        expect(readRun()).toEqual([]);
        expect(readTemp("lastActionPerformed")).toBe("none");
        expect(readTemp("autoLoop")).toBe("true");
    });

    it("keeps the list of girls, which the next run overwrites", async () => {
        setTemp("filteredGirlsList", `["11","12"]`);

        await loadPage()("home");

        expect(readTemp("filteredGirlsList")).toBe(`["11","12"]`);
    });

    it("leaves the last action of another block alone", async () => {
        setTemp("lastActionPerformed", "quest");

        await loadPage()("home");

        expect(readTemp("lastActionPerformed")).toBe("quest");
    });

    it("ends once per page load, not a run started on the page since", async () => {
        const handlePage = loadPage();
        await handlePage("home");
        storeRun();

        await handlePage("home");

        expect(readRun()).toEqual(Object.keys(RUN));
        expect(readTemp("autoLoop")).toBe("false");
    });

    it("goes on while the player is on another page", async () => {
        await loadPage()("club");

        expect(readRun()).toEqual(Object.keys(RUN));
        expect(readTemp("lastActionPerformed")).toBe("haremGirl");
    });
});
