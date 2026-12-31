import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const MILLION = 1_000_000;
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`HHAuto_Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const pageData = unsafeWindow as unknown as Record<string, unknown>;

// A team run is asked through the page handler, as on a page load.
function loadPage(currentPage: string) {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage,
    };
    return { context, showPage: () => handlePageSpecific(context) };
}

const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
const readTarget = () => /GotoPage : (\S+) in/.exec(readLog())?.[1] ?? null;
const readMessages = () => $("[id=popup_message_harem]").toArray().map((el) => $(el).text().replace(/\s+/g, " "));

const savedMenuCommand = GM_registerMenuCommand;
const savedAddStyle = GM_addStyle;
const restoreLocation = MockHelper.snapshotLocation();

function setMoney(money: number) {
    (pageData.shared as { Hero: Record<string, unknown> }).Hero.currencies = { soft_currency: money };
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    localStorage.clear();
    sessionStorage.clear();
    setTemp("autoLoop", "true");
    localStorage.setItem("HHAuto_Setting_showHaremTools", "false");
    localStorage.setItem("HHAuto_Setting_showHaremAvatarMissingGirls", "false");
    MockHelper.mockHeroLevel(100);
    setMoney(1000 * MILLION);
    window.GM_registerMenuCommand = (() => undefined) as unknown as typeof GM_registerMenuCommand;
    window.GM_addStyle = (() => undefined) as unknown as typeof GM_addStyle;
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    window.GM_registerMenuCommand = savedMenuCommand;
    window.GM_addStyle = savedAddStyle;
    for (const name of ["shared", "girls_data_list"]) delete pageData[name];
    document.body.innerHTML = "";
    restoreLocation();
});

describe("a team run on the waifu page", () => {
    const skilled = (id: number, rarity: string, ...points: (number | undefined)[]) => ({
        id_girl: id, rarity, shards: 100,
        skill_tiers_info: Object.fromEntries(points.map((used, i) => [i + 1, { skill_points_used: used }])),
    });

    async function showWaifuPage() {
        MockHelper.mockDomain("www.hentaiheroes.com", "waifu.html");
        MockHelper.mockPage("waifu", `<div class="waifu-page-container"><div class="girl-display"></div></div>`);
        const page = loadPage("waifu");
        await page.showPage();
        return page;
    }

    beforeEach(() => {
        setTemp("haremGirlActions", "skills");
        setTemp("haremGirlMode", "team");
        pageData.girls_data_list = [
            skilled(11, "mythic", 5, 3),
            skilled(12, "starting", 2),
            skilled(13, "common", undefined, 4),
            skilled(14, "rare", 0, 0),
            skilled(15, "epic"),
        ];
    });

    it("notes the scrolls spent on each girl by rarity and goes to the harem", async () => {
        const { context } = await showWaifuPage();
        // 5 + 3 = 8; the starting girl takes common scrolls; a tier without a number counts as 0.
        expect(JSON.parse(readTemp("haremTeamScrolls")!)).toEqual({
            mythic: { 11: 8 }, legendary: {}, epic: {}, rare: {}, common: { 12: 2, 13: 4 },
        });
        expect(context.busy).toBe(true);
        expect(readMessages()).toEqual([expect.stringContaining("Give skills : Get scrolls (1sec)")]);
        expect(readTarget()).toBe("/characters.html");
    });

    it("takes the girls also from an object", async () => {
        pageData.girls_data_list = { a: skilled(11, "legendary", 7) };
        await showWaifuPage();
        expect(JSON.parse(readTemp("haremTeamScrolls")!).legendary).toEqual({ 11: 7 });
    });

    it.each([
        ["for a list", "list", "skills"],
        ["without an action", "team", ""],
    ])("does nothing %s", async (_name, mode, action) => {
        setTemp("haremGirlMode", mode);
        setTemp("haremGirlActions", action);
        const { context } = await showWaifuPage();
        expect(context.busy).toBe(false);
        expect(readTemp("haremTeamScrolls")).toBeNull();
        expect(readTarget()).toBeNull();
        expect(readTemp("haremGirlMode")).toBe(mode);
    });

    it("runs once per page load", async () => {
        const { context, showPage } = await showWaifuPage();
        await showPage();
        expect(readMessages()).toHaveLength(1);
        expect(context.busy).toBeUndefined();
    });

    it("ends with a girl of an unknown rarity", async () => {
        pageData.girls_data_list = [skilled(11, "unheard", 5)];
        const { context } = await showWaifuPage();
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readTemp("autoLoop")).toBe("true");
        expect(readLog()).toContain("ERROR: run harem auto: TypeError");
        expect(readTarget()).toBeNull();
    });
});

describe("a team run on the harem page", () => {
    /** The resets sent, each with the address the game sees as its origin. */
    let sent: { girl: number, action: string, from: string }[];
    let answer: (girl: number, onDone: (data: unknown) => void) => void;

    const ALL = {
        moneyToKeep: "0", resetMythicGirls: true, resetLegendaryGirls: true, resetEpicGirls: true,
        resetRareGirls: true, resetCommonGirls: true,
    };
    const address = () => window.location.pathname + window.location.search;

    function setRun({ team = {}, settings = {}, spent = {} }: {
        team?: Record<string, unknown>, settings?: Record<string, unknown>, spent?: unknown,
    }) {
        setTemp("haremGirlActions", "skills");
        setTemp("haremGirlMode", "team");
        setTemp("haremTeam", { team: [], girlIds: [1, 2], ...team });
        setTemp("haremTeamSettings", { ...ALL, ...settings });
        setTemp("haremTeamScrolls", spent);
    }

    async function showHarem() {
        MockHelper.mockDomain("www.hentaiheroes.com", "characters.html", "?a=1");
        MockHelper.mockPage("harem", `<div id="harem_right"><div class="avatar-box"></div></div>`);
        const page = loadPage("harem");
        await page.showPage();
        return page;
    }

    const readGirls = () => sent.map(({ girl }) => girl);

    beforeEach(() => {
        sent = [];
        answer = (_girl, onDone) => onDone({ success: true });
        (pageData.shared as Record<string, unknown>).general = {
            hh_ajax: (params: { action: string, id_girl: number }, onDone: (data: unknown) => void) => {
                sent.push({ girl: params.id_girl, action: params.action, from: address() });
                answer(params.id_girl, onDone);
            },
        };
    });

    it("resets girls until the scrolls are enough and goes to the first girl of the team", async () => {
        // 3 + 4 = 7 reaches the 6 needed, the third girl keeps her skills.
        setRun({ team: { scrolls_epic: 6 }, spent: { epic: { 21: 3, 22: 4, 23: 5 } } });
        const { context } = await showHarem();
        expect(sent).toEqual([
            { girl: 21, action: "girl_skills_reset", from: "/girl/21?resource=skills" },
            { girl: 22, action: "girl_skills_reset", from: "/girl/22?resource=skills" },
        ]);
        expect(address()).toBe("/characters.html?a=1");
        expect(context.busy).toBe(true);
        expect(readMessages()).toEqual([expect.stringContaining("Give skills : resetting epic (7sec)")]);
        expect(readTemp("haremGirlMode")).toBe("team");
        expect(readTarget()).toBe("/girl/1?resource=equipment");
    });

    it("stops exactly at the number needed", async () => {
        setRun({ team: { scrolls_epic: 3 }, spent: { epic: { 21: 3, 22: 4 } } });
        await showHarem();
        expect(readGirls()).toEqual([21]);
    });

    it("goes through the rarities from mythic to common", async () => {
        setRun({
            team: { scrolls_common: 1, scrolls_rare: 1, scrolls_epic: 1, scrolls_legendary: 1, scrolls_mythic: 1 },
            spent: { common: { 25: 1 }, rare: { 24: 1 }, epic: { 23: 1 }, legendary: { 22: 1 }, mythic: { 21: 1 } },
        });
        await showHarem();
        expect(readGirls()).toEqual([21, 22, 23, 24, 25]);
    });

    it("leaves out a rarity the player did not choose, one without need and one without girls", async () => {
        setRun({
            team: { scrolls_mythic: 1, scrolls_legendary: 1, scrolls_epic: 0, scrolls_rare: 1 },
            settings: { resetMythicGirls: false },
            spent: { mythic: { 21: 5 }, legendary: {}, epic: { 23: 5 }, rare: { 24: 5 } },
        });
        await showHarem();
        expect(readGirls()).toEqual([24]);
        expect(readMessages()).toHaveLength(1);
    });

    it("keeps the skills of the team's own girls", async () => {
        setRun({ team: { scrolls_epic: 5, girlIds: [21, 2] }, spent: { epic: { 21: 5, 22: 5 } } });
        await showHarem();
        expect(readGirls()).toEqual([22]);
        expect(readTarget()).toBe("/girl/21?resource=equipment");
    });

    it("keeps the money the player wants to keep, and tries a cheaper girl", async () => {
        // A scroll costs 5M. 100M - 2*5M = 90M; then 90M - 5*5M = 65M is under 80M, 90M - 2*5M = 80M is not.
        setMoney(100 * MILLION);
        setRun({
            team: { scrolls_epic: 99 }, settings: { moneyToKeep: "80000000" },
            spent: { epic: { 21: 2, 22: 5, 23: 2, 24: 1 } },
        });
        await showHarem();
        expect(readGirls()).toEqual([21, 23]);
    });

    it.each(["80 000 000", "80\u202f000\u202f000", " 80000000 "])("reads the money to keep with spaces: %j", async (moneyToKeep) => {
        // 100M - 2*5M = 90M; then 90M - 5*5M = 65M is under 80M.
        setMoney(100 * MILLION);
        setRun({ team: { scrolls_epic: 99 }, settings: { moneyToKeep }, spent: { epic: { 21: 2, 22: 5 } } });
        await showHarem();
        expect(readGirls()).toEqual([21]);
    });

    it.each(["80.000.000", "80M"])("resets nobody when the money to keep is no number: %j", async (moneyToKeep) => {
        setMoney(100 * MILLION);
        setRun({ team: { scrolls_epic: 99 }, settings: { moneyToKeep }, spent: { epic: { 21: 1 } } });
        await showHarem();
        expect(readGirls()).toEqual([]);
        expect(readTarget()).toBe("/girl/1?resource=equipment");
    });

    it("counts the money over all rarities", async () => {
        // 100M - 4*5M = 80M; 80M - 1*5M is under the 80M to keep.
        setMoney(100 * MILLION);
        setRun({
            team: { scrolls_mythic: 4, scrolls_rare: 1 }, settings: { moneyToKeep: "80000000" },
            spent: { mythic: { 21: 4 }, rare: { 22: 1 } },
        });
        await showHarem();
        expect(readGirls()).toEqual([21]);
    });

    it("resets without a limit when the field for the money is empty", async () => {
        setMoney(0);
        setRun({ team: { scrolls_epic: 1 }, settings: { moneyToKeep: "" }, spent: { epic: { 21: 2 } } });
        await showHarem();
        expect(readGirls()).toEqual([21]);
    });

    it.each([
        ["refused with the game's popup", true, 1_000],
        ["without an answer for 20 s", false, 21_000],
    ])("stops all resets after one %s, but goes on to the team", async (_case, hasPopup, waitMs) => {
        answer = (girl, onDone) => {
            if (girl !== 22) onDone({ success: true });
            else if (hasPopup) $("body").append(`<div id="simple_text_popup"></div>`);
        };
        setRun({ team: { scrolls_epic: 99, scrolls_rare: 1 }, spent: { epic: { 21: 1, 22: 1, 23: 1 }, rare: { 24: 1 } } });
        const shown = showHarem();
        await jest.advanceTimersByTimeAsync(waitMs);
        expect((await shown).context.busy).toBe(true);
        expect(readGirls()).toEqual([21, 22]);
        expect(address()).toBe("/characters.html?a=1");
        expect(readLog()).toContain("Failed to get enough epic scrolls, stop process");
        expect(readTarget()).toBe("/girl/1?resource=equipment");
    });

    it("counts an answer without success as done", async () => {
        answer = (_girl, onDone) => onDone({ success: false });
        setRun({ team: { scrolls_epic: 2 }, spent: { epic: { 21: 1, 22: 1 } } });
        await showHarem();
        expect(readGirls()).toEqual([21, 22]);
    });

    it("waits for each answer before the next reset", async () => {
        let finish: () => void = () => undefined;
        answer = (_girl, onDone) => { finish = () => onDone({ success: true }); };
        setRun({ team: { scrolls_epic: 2 }, spent: { epic: { 21: 1, 22: 1 } } });
        const shown = showHarem();
        await jest.advanceTimersByTimeAsync(5000);
        expect(readGirls()).toEqual([21]);
        finish();
        await jest.advanceTimersByTimeAsync(0);
        expect(readGirls()).toEqual([21, 22]);
        finish();
        await shown;
    });

    it("goes straight to the team when nothing has been noted", async () => {
        setRun({ team: { scrolls_epic: 2 } });
        sessionStorage.removeItem("HHAuto_Temp_haremTeamScrolls");
        sessionStorage.removeItem("HHAuto_Temp_haremTeamSettings");
        await showHarem();
        expect(sent).toEqual([]);
        expect(readTarget()).toBe("/girl/1?resource=equipment");
    });

    it("ends with a team without girls", async () => {
        setRun({ team: { girlIds: [] } });
        const { context } = await showHarem();
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readTarget()).toBeNull();
    });

    it("ends with an error when no team is stored", async () => {
        setRun({});
        sessionStorage.removeItem("HHAuto_Temp_haremTeam");
        setTemp("autoLoop", "false");
        const { context } = await showHarem();
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readTemp("autoLoop")).toBe("true");
        expect(readLog()).toContain("ERROR: run harem auto: TypeError");
    });

    it("leaves a run over a list alone", async () => {
        setRun({ team: { scrolls_epic: 1 }, spent: { epic: { 21: 1 } } });
        setTemp("haremGirlMode", "list");
        const { context } = await showHarem();
        expect(context.busy).toBe(false);
        expect(sent).toEqual([]);
        expect(readTemp("haremGirlMode")).toBe("list");
    });

    it("ends the run and reloads when the player closes the message", async () => {
        setRun({ team: { scrolls_epic: 1 }, spent: { epic: { 21: 1 } } });
        answer = () => undefined;
        void showHarem();
        await jest.advanceTimersByTimeAsync(300);
        $("#popup_message_harem_close").trigger("click");
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readLog()).toContain("safeReload: scheduled");
    });
});
