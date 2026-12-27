import { MockHelper } from "../../testHelpers/MockHelpers";
import {
    loadTeamScript, openTeamPopup, selectTeam, showTeamList, tickTeamList, type TeamPageGirl,
} from "../../testHelpers/TeamPages";

// The bulbs a team needs: the hint on the team list and "Stuff Team" of the
// team popup, both asked through the page handler.

const PREFIX = "HHAuto_";
const NOW = Date.UTC(2026, 0, 10, 12);

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "availableGirls", "teamGirls", "teams_data"];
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
        Hero: {
            infos: { id: 1, level: 400, class: 3 }, energies: {},
            currencies: {
                soft_currency: 1_000_000,
                scrolls_mythic: 50, scrolls_legendary: 40, scrolls_epic: 30, scrolls_rare: 16, scrolls_common: 0,
            },
        },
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

const MIXED_TEAM: TeamPageGirl[] = [
    { id: 1001, rarity: "mythic", grades: 6, spent: [3, 1] },
    { id: 1002, rarity: "mythic", grades: 6, spent: [6] },
    { id: 1003, rarity: "legendary", grades: 5 },
    { id: 1004, rarity: "legendary", grades: 3 },
    // Holds more points than the 22 of four tiers.
    { id: 1005, rarity: "epic", grades: 5, spent: [10, 10, 5] },
    { id: 1006, rarity: "rare", grades: 3 },
    { id: 1007, rarity: "common", grades: 1 },
];
// Mythic: 31 for the leader and 26 for the other, less 4 and 6 spent = 47.
// Legendary: 23 + 19 = 42. Epic: 22 - 25, so none. Rare: 16. Common: 9.

const RARITIES = ["Mythic", "Legendary", "Epic", "Rare", "Common"];

/** jsdom lays nothing out: shown is what neither itself nor a parent hides. */
function isShown(element: Element | null): boolean {
    for (let node = element; node !== null; node = node.parentElement) {
        if (getComputedStyle(node).display === "none") return false;
    }
    return element !== null;
}

const findSwitch = (rarity: string) => document.getElementById(`stuffTeamReset${rarity}Girls`) as HTMLInputElement;

/** The rows the popup shows: needed, owned, and whether girls can be reset for more. */
function readRows() {
    return RARITIES.flatMap((rarity) => {
        const row = findSwitch(rarity).closest(".rowLine");
        if (!isShown(row)) return [];
        const [, needed, owned] = /Needed: (\d+)\/Owned: (\d+)/.exec(row!.textContent!)!;
        return [{ rarity, needed: Number(needed), owned: Number(owned), canReset: isShown(findSwitch(rarity)) }];
    });
}

const openStuffTeam = () => { $("#hhTsStuff").trigger("click"); };
const launch = () => { $("#stuffTeamSubmit").trigger("click"); };

describe("Stuff Team", () => {
    // Leader: all five tiers. Everybody else: four.
    it.each([
        ["mythic", 6, 31, 26],
        ["legendary", 5, 27, 23],
        ["legendary", 3, 19, 19],
        ["epic", 5, 25, 22],
        ["epic", 3, 18, 18],
        ["rare", 5, 21, 19],
        ["rare", 3, 16, 16],
        ["common", 5, 19, 18],
        ["common", 3, 15, 15],
        ["common", 1, 9, 9],
    ])("counts the bulbs of a %s girl with %i grades: %i as leader, %i otherwise", (rarity, grades, asLeader, asMember) => {
        openTeamPopup([{ id: 1001, rarity, grades }]);
        openStuffTeam();
        expect(readRows().map(({ needed }) => needed)).toEqual([asLeader]);

        openTeamPopup([{ id: 1001, rarity, grades }, { id: 1002, rarity, grades }]);
        openStuffTeam();
        expect(readRows().map(({ needed }) => needed)).toEqual([asLeader + asMember]);
    });

    it("lists what the team needs and offers a reset only where bulbs are missing", () => {
        openTeamPopup(MIXED_TEAM);
        openStuffTeam();
        expect(readRows()).toEqual([
            { rarity: "Mythic", needed: 47, owned: 50, canReset: false },
            { rarity: "Legendary", needed: 42, owned: 40, canReset: true },
            { rarity: "Rare", needed: 16, owned: 16, canReset: false },
            { rarity: "Common", needed: 9, owned: 0, canReset: true },
        ]);
    });

    it("names the cost, 5M for each of the 114 bulbs", () => {
        openTeamPopup(MIXED_TEAM);
        openStuffTeam();
        expect($("#HHAutoPopupGlobalPopup").attr("class")).toBe("stuffTeamMenu");
        expect($("#HHAutoPopupGlobalContent").text()).toContain("570M");
    });

    it("opens nothing without a girl in the hexagons", () => {
        jest.spyOn(window, "confirm").mockReturnValue(true);
        openTeamPopup([]);
        openStuffTeam();
        expect(document.getElementById("stuffTeamSubmit")).toBeNull();
        expect($("#HHAutoPopupGlobalPopup").attr("class")).toBe("hhTeamSelectionPopup");
    });

    it("keeps the team and the choice for the pages of the run", () => {
        openTeamPopup(MIXED_TEAM);
        openStuffTeam();
        findSwitch("Legendary").checked = true;
        $("#moneyToKeep").val("1000");
        launch();

        expect(readStored("Temp_haremGirlActions")).toBe("skills");
        expect(readStored("Temp_haremGirlMode")).toBe("team");
        expect(readStored("Temp_lastActionPerformed")).toBe("haremGirl");
        expect(readStoredJson("Temp_haremTeamSettings")).toEqual({
            moneyToKeep: "1000",
            resetMythicGirls: false,
            resetLegendaryGirls: true,
            resetEpicGirls: false,
            resetRareGirls: false,
            resetCommonGirls: false,
        });
        const team = readStoredJson("Temp_haremTeam");
        expect(team).toMatchObject({
            girlIds: [1001, 1002, 1003, 1004, 1005, 1006, 1007],
            scrolls_mythic: 47, scrolls_legendary: 42, scrolls_rare: 16, scrolls_common: 9,
        });
        expect(team).not.toHaveProperty("scrolls_epic");
        expect(team.team.map((girl: { id_girl: number }) => girl.id_girl)).toEqual([1001, 1002, 1003, 1004, 1005, 1006, 1007]);
    });

    it("suggests keeping 500 million", () => {
        openTeamPopup(MIXED_TEAM);
        openStuffTeam();
        launch();
        expect(readStoredJson("Temp_haremTeamSettings").moneyToKeep).toBe("500000000");
    });

    it("takes digits with the thousands separator of the game, a narrow no-break space", () => {
        openTeamPopup(MIXED_TEAM);
        openStuffTeam();
        const field = document.getElementById("moneyToKeep") as HTMLInputElement;
        field.value = "500\u202f000";
        expect(field.checkValidity()).toBe(true);
        field.value = "500 000";
        expect(field.checkValidity()).toBe(false);
    });

    it.each(RARITIES)("goes to the waifu page first when %s girls are to be reset", (rarity) => {
        openTeamPopup(MIXED_TEAM);
        openStuffTeam();
        findSwitch(rarity).checked = true;
        launch();
        expect(readStoredJson("Temp_LastPageCalled").page).toBe("/waifu.html");
        expect(readStored("Temp_autoLoop")).toBe("false");
    });

    it("goes to the harem when nobody is to be reset", () => {
        openTeamPopup(MIXED_TEAM);
        openStuffTeam();
        launch();
        expect(readStoredJson("Temp_LastPageCalled").page).toBe("/characters.html");
    });

    it("counts the launch as work on the team", async () => {
        openTeamPopup(MIXED_TEAM);
        openStuffTeam();
        await pass(60_000);
        launch();
        expect(readStoredJson("Temp_workPause")).toMatchObject({ zone: "team", since: NOW, lastActivity: NOW + 60_000 });
    });
});

describe("the hint on the team list", () => {
    const readHints = () => $(".team-right-part-container .hhScrollTooltip").get().map((hint) => hint.getAttribute("tooltip"));

    it("shows needed and owned bulbs of the selected team after a moment", async () => {
        showTeamList([MIXED_TEAM]);
        await pass(99);
        expect(readHints()).toEqual([]);

        await pass(1);
        expect(readHints()).toHaveLength(1);
        const text = $("<div>").html(readHints()[0]!).text();
        expect(text).toMatch(/Mythic: 47\/50\s+Legendary: 42\/40\s+Rare: 16\/16\s+Common: 9\/0/);
        expect(text).not.toContain("Epic");
    });

    it("follows the player to another team", async () => {
        showTeamList([MIXED_TEAM, MIXED_TEAM.map(({ id }) => ({ id, rarity: "epic", grades: 3 }))]);
        await pass(100);
        selectTeam(1);
        expect(readHints()).toEqual([]);

        await pass(100);
        expect(readHints()).toHaveLength(1);
        // Seven times 18.
        expect(readHints()[0]).toContain("Epic: 126/30");
        expect(readHints()[0]).not.toContain("Mythic:");
    });

    it("shows nothing for a team that is not full", async () => {
        showTeamList([MIXED_TEAM.slice(0, 6)]);
        await pass(100);
        expect(readHints()).toEqual([]);
    });

    it("is drawn once per page load, however often the loop comes by", async () => {
        showTeamList([MIXED_TEAM]);
        await pass(100);
        const hint = $(".hhScrollTooltip")[0];
        void tickTeamList();
        await pass(100);
        expect($(".hhScrollTooltip").get()).toEqual([hint]);
        expect($(".hhScrollTooltip")[0]).toBe(hint);
    });
});
