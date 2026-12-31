import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// "Build team automatically": the swap from the pre-battle page, and the way back in the arena.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readSetting = (name: string) => localStorage.getItem(`HHAuto_Setting_${name}`);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;
const pageData = unsafeWindow as unknown as Record<string, unknown>;

type Answer = (answer: object) => void;
let ajax: jest.Mock<void, [Record<string, unknown>, Answer]>;

const team = (slot: number, ...girls: number[]) => ({ id_team: 100 + slot, slot_index: slot, girls_ids: girls });
const girl = (id: number, level: number, awakening_level: number, rarity = "rare") =>
    ({ id_girl: id, name: `Girl ${id}`, rarity, element: "sun", level, xp: level * 100, awakening_level });

function loadPage(currentPage: string) {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handlePentaDrill")!;
    const makeContext = (): AutoLoopContext => ({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true, currentPage,
    });
    return {
        run: () => block.steps[0].fn(makeContext()),
        handlePage: () => handlePageSpecific(makeContext()),
        ...timers,
    };
}

function openPreBattle(...girls: [id: number, level: number, cap: number][]) {
    MockHelper.mockDomain("www.hentaiheroes.com", "/penta-drill-pre-battle", "?id_opponent=1002");
    MockHelper.mockPage("penta_drill_pre_battle", `<button id="perform_opponent"></button>`);
    pageData.hero_fighter = {
        team: [{
            girls: girls.map(([id, level, level_cap]) =>
                ({ id_girl: id, level, level_cap, awakening_costs: 40, girl: { name: `Girl ${id}`, element: "sun" } })),
        }],
    };
    const onFight = jest.fn();
    $("#perform_opponent").on("click", onFight);
    return { page: loadPage("penta_drill_pre_battle"), onFight };
}

let fetchPage: jest.Mock;

const writeEditPage = (teams: object[], girls: object[]) =>
    `<script>\n\tvar all_teams = ${JSON.stringify(teams)};\n\tvar availableGirls = ${JSON.stringify(girls)};\n</script>`;

/** Runs the pre-battle page with a finished girl, the edit page holding these teams and girls. */
async function build(teams: object[], girls: object[]) {
    fetchPage.mockResolvedValue({ ok: true, text: async () => writeEditPage(teams, girls) });
    const opened = openPreBattle([3, 750, 750]);
    opened.page.clearTimer("nextPentaDrillBuildTime");
    await opened.page.run();
    await jest.advanceTimersByTimeAsync(0);
    return opened;
}

function openArena(teams: object[]) {
    MockHelper.mockDomain("www.hentaiheroes.com", "/penta-drill-arena.html");
    MockHelper.mockPage("penta_drill_arena", `
        <div class="player-info-container"><div class="change-team-container"><a id="change_team"></a></div></div>
        <div class="opponent-info-container"><div class="change-team-container"><a id="change_team"></a></div></div>`);
    pageData.player_datas = { team: teams };
    return loadPage("penta_drill_arena");
}

const answer = () => ajax.mock.calls[0][1]({ success: true });
const readKeeps = () => JSON.parse(localStorage.getItem("HHAuto_Temp_pentaDrillTeamKeeps") ?? "{}");

const TEAMS = [team(1, 1, 2), team(2, 3)];
const GIRLS = [girl(1, 200, 0), girl(2, 250, 0), girl(3, 750, 10), girl(4, 100, 0), girl(5, 50, 0)];

describe("the team building of the penta drill", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom cannot navigate and says so.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem("HHAuto_Temp_autoLoop", "true");
        for (const name of ["autoPentaDrill", "autoPentaDrillXp", "autoPentaDrillXpBuild"]) setSetting(name, "true");
        setSetting("waitforContest", "false");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(100);
        MockHelper.mockBoosterInventory();
        MockHelper.mockEnergiesDrill(3, 10);
        unsafeWindow.shared!.Hero!.energies.drill.next_refresh_ts = 0;
        ajax = jest.fn();
        fetchPage = jest.fn().mockReturnValue(new Promise(() => undefined));
        (global as unknown as Record<string, unknown>).fetch = fetchPage;
        (unsafeWindow.shared as unknown as Record<string, unknown>).general = { hh_ajax: ajax };
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete unsafeWindow.shared;
        delete (global as unknown as Record<string, unknown>).fetch;
        for (const name of ["hero_fighter", "player_datas"]) delete pageData[name];
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("on the pre-battle page", () => {
        it.each([["at her cap", 250, 250], ["at the last level", 750, 750]])(
            "reads the teams in the background for a girl %s", async (_what, level, cap) => {
                const { page, onFight } = openPreBattle([1, 200, 250], [2, level, cap]);
                await page.run();
                expect(onFight).not.toHaveBeenCalled();
                expect(fetchPage.mock.calls[0][0]).toBe("/edit-penta-drill-team?team_slot=1");
                expect(readTemp("autoLoop")).toBe("false");
                expect(readTarget()).toBeUndefined();
                expect(page.getSecondsLeft("nextPentaDrillBuildTime")).toBe(3600);
            });

        it.each([["everybody gains experience", () => undefined, 200], ["it is off", () => setSetting("autoPentaDrillXpBuild", "false"), 250],
            ["XP training is off", () => setSetting("autoPentaDrillXp", "false"), 250]])(
            "fights when %s", async (_what, prepare, level) => {
                prepare();
                const { page, onFight } = openPreBattle([1, level, 250]);
                await page.run();
                expect(onFight).toHaveBeenCalledTimes(1);
            });

        it("fights while the last attempt is less than an hour old, and stops if that is wanted", async () => {
            let opened = openPreBattle([1, 250, 250]);
            opened.page.setTimer("nextPentaDrillBuildTime", 60);
            await opened.page.run();
            expect(opened.onFight).toHaveBeenCalledTimes(1);
            setSetting("autoPentaDrillXpStop", "true");
            opened = openPreBattle([1, 250, 250]);
            opened.page.setTimer("nextPentaDrillBuildTime", 60);
            await opened.page.run();
            expect(opened.onFight).not.toHaveBeenCalled();
            expect(readTarget()).toBeUndefined();
        });

        it("awakens before it replaces", async () => {
            setSetting("autoPentaDrillXpAwaken", "true");
            await openPreBattle([1, 250, 250]).page.run();
            expect(readTarget()).toBe("/girl/1");
        });
    });

    describe("with the teams read", () => {
        it("saves all teams and goes back to the arena", async () => {
            const { page, onFight } = await build(TEAMS, GIRLS);
            expect(ajax).toHaveBeenCalledTimes(1);
            expect(ajax.mock.calls[0][0]).toEqual({
                action: "edit_multiple_teams", battle_type: "penta_drill", id_team: 101,
                teams_list: { 101: [1, 4], 102: [5] }, team_slots: { 101: 1, 102: 2 },
            });
            expect(readTarget()).toBeUndefined();
            answer();
            expect(readTarget()).toBe("/penta-drill-arena.html");
            expect(page.getTimer("nextPentaDrillBuildTime")).toBe(-1);
            expect(onFight).not.toHaveBeenCalled();
        });

        it("waits an hour when some places stay without experience", async () => {
            const { page } = await build(TEAMS, GIRLS.slice(0, 4));
            answer();
            expect(page.getSecondsLeft("nextPentaDrillBuildTime")).toBe(3600);
        });

        it("goes back when the game does not answer", async () => {
            const { page } = await build(TEAMS, GIRLS);
            jest.advanceTimersByTime(20_000);
            expect(readTarget()).toBe("/penta-drill-arena.html");
            expect(page.getSecondsLeft("nextPentaDrillBuildTime")).toBeGreaterThan(3000);
        });

        it("saves nothing when nobody can come in", async () => {
            const { page } = await build(TEAMS, GIRLS.slice(0, 3));
            expect(ajax).not.toHaveBeenCalled();
            expect(readTarget()).toBe("/penta-drill-arena.html");
            expect(page.getSecondsLeft("nextPentaDrillBuildTime")).toBe(3600);
        });

        it.each<[string, () => unknown]>([
            ["has no teams", () => Promise.resolve({ ok: true, text: async () => writeEditPage([], GIRLS) })],
            ["has an empty place in a team", () => Promise.resolve({ ok: true, text: async () => writeEditPage([team(1, 2, 0)], GIRLS) })],
            ["has no girls", () => Promise.resolve({ ok: true, text: async () => writeEditPage(TEAMS, []) })],
            ["is another page", () => Promise.resolve({ ok: true, text: async () => "<html></html>" })],
            ["is refused", () => Promise.resolve({ ok: false })],
            ["is out of reach", () => Promise.reject(new Error("offline"))],
        ])("tries again after ten minutes when the edit page %s", async (_what, answerPage) => {
            fetchPage.mockImplementation(answerPage);
            const { page } = openPreBattle([3, 750, 750]);
            await page.run();
            await jest.advanceTimersByTimeAsync(0);
            expect(ajax).not.toHaveBeenCalled();
            expect(readTarget()).toBe("/penta-drill-arena.html");
            expect(page.getSecondsLeft("nextPentaDrillBuildTime")).toBe(600);
        });

        it("gives up on an edit page that never comes", async () => {
            fetchPage.mockImplementation((_address: string, { signal }: { signal: AbortSignal }) =>
                new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))));
            const { page } = openPreBattle([3, 750, 750]);
            await page.run();
            await jest.advanceTimersByTimeAsync(29_000);
            expect(readTarget()).toBeUndefined();
            await jest.advanceTimersByTimeAsync(1_000);
            expect(readTarget()).toBe("/penta-drill-arena.html");
        });

        it("does not swap again when the last swap is not in the teams", async () => {
            await build(TEAMS, GIRLS);
            answer();
            ajax.mockClear();
            await build(TEAMS, GIRLS);
            expect(ajax).not.toHaveBeenCalled();
        });

        it("follows the choices", async () => {
            setSetting("autoPentaDrillXpRarity", "onlyMythic");
            setSetting("autoPentaDrillXpLevel", "low");
            await build([team(1, 3)], [...GIRLS, girl(6, 90, 0, "mythic"), girl(7, 80, 0, "mythic")]);
            expect(ajax.mock.calls[0][0].teams_list).toEqual({ 101: [7] });
        });

        it.each([["comes in", "true", 6], ["stays out without \"Awaken girls\"", "false", 1]])(
            "a girl at her cap %s", async (_what, awaken, expected) => {
                setSetting("autoPentaDrillXpAwaken", awaken);
                await build([team(1, 3)], [...GIRLS.filter(({ id_girl }) => id_girl !== 2), girl(6, 300, 1)]);
                expect(ajax.mock.calls[0][0].teams_list).toEqual({ 101: [expected] });
            });
    });

    describe("the player's own teams", () => {
        const swap = async (teams: ReturnType<typeof team>[], girls: object[]) => {
            sessionStorage.removeItem("HHAuto_Temp_pentaDrillLastSwap");
            ajax.mockClear();
            await build(teams, girls);
            const saved = ajax.mock.calls[0][0].teams_list as Record<string, number[]>;
            return teams.map((one) => ({ ...one, girls_ids: saved[one.id_team] }));
        };
        const readOriginal = () => readKeeps()[101].original.map(({ girls }: { girls: number[] }) => girls);
        const finish = (...ids: number[]) => [...GIRLS, girl(6, 40, 0), girl(7, 30, 0)]
            .map((one) => ids.includes(one.id_girl) ? { ...one, level: 750, awakening_level: 10 } : one);

        it("stay kept over several swaps", async () => {
            const first = await swap(TEAMS, GIRLS);
            await swap(first, finish(4));
            expect(readOriginal()).toEqual([[1, 2], [3]]);
        });

        it("stay kept when a save was refused", async () => {
            const first = await swap(TEAMS, GIRLS);
            await swap(first, finish(4));
            await swap(first, finish(4));
            expect(readOriginal()).toEqual([[1, 2], [3]]);
        });

        it("are the new ones when the player changes them", async () => {
            await swap(TEAMS, GIRLS);
            await swap([team(1, 1, 5), team(2, 3)], finish());
            expect(readOriginal()).toEqual([[1, 5], [3]]);
        });

        it("come back with the button in the arena", async () => {
            const built = await swap(TEAMS, GIRLS);
            ajax.mockClear();
            const page = openArena(built);
            await page.handlePage();
            await page.handlePage();
            const button = $("#hhPentaDrillRestore");
            expect(button).toHaveLength(1);
            expect(button.closest(".player-info-container")).toHaveLength(1);
            expect(button.text()).toBe("Restore my teams");
            button.trigger("click").trigger("click");
            expect(ajax).toHaveBeenCalledTimes(1);
            expect(ajax.mock.calls[0][0].teams_list).toEqual({ 101: [1, 2], 102: [3] });
            expect(readSetting("autoPentaDrillXpBuild")).toBe("true");
            answer();
            expect(readSetting("autoPentaDrillXpBuild")).toBe("false");
            expect(readKeeps()).toEqual({});
        });

        it.each([["nothing is kept", false, TEAMS], ["another account is open", true, [team(3, 1, 2)]]])(
            "have no button when %s", async (_what, isKept, teams) => {
                if (isKept) await swap(TEAMS, GIRLS);
                await openArena(teams).handlePage();
                expect($("#hhPentaDrillRestore")).toHaveLength(0);
            });

        it("survive an update of the script", async () => {
            await swap(TEAMS, GIRLS);
            const { deleteTempValues } = require("../../../src/core/state/storedValues") as typeof import("../../../src/core/state/storedValues");
            deleteTempValues();
            expect(readOriginal()).toEqual([[1, 2], [3]]);
        });
    });
});
