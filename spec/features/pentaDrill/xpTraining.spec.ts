import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// "XP training": what the script does with the girls it finds on the pre-battle page.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const HOUR = 3_600_000;
const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;
const pageData = unsafeWindow as unknown as Record<string, unknown>;

const girl = (id: number, level: number, level_cap: number, element = "sun") => ({
    id_girl: id, level, level_cap, awakening_costs: 40, girl: { name: `Girl ${id}`, element },
});

function loadPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handlePentaDrill")!;
    const makeContext = (): AutoLoopContext => ({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true, currentPage: "home",
    });
    return {
        isReady: () => block.precondition(makeContext()) === true,
        run: () => block.steps[0].fn(makeContext()),
        findRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").filter((_i, row) => $(row).text().startsWith("Penta girls"));
        },
        ...timers,
    };
}

/** The pre-battle page; the teams are split to show that all of them count. */
function showPreBattle(...girls: ReturnType<typeof girl>[]) {
    MockHelper.mockDomain("www.hentaiheroes.com", "/penta-drill-pre-battle", "?id_opponent=1002");
    MockHelper.mockPage("penta_drill_pre_battle", `<button id="perform_opponent"></button>`);
    pageData.hero_fighter = { team: [{ girls: girls.slice(0, 1) }, { girls: girls.slice(1) }] };
    const onFight = jest.fn();
    $("#perform_opponent").on("click", onFight);
    return onFight;
}

describe("the XP training of the penta drill", () => {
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
        for (const name of ["autoPentaDrill", "autoPentaDrillXp", "showInfo"]) setSetting(name, "true");
        setSetting("waitforContest", "false");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(100);
        MockHelper.mockBoosterInventory();
        MockHelper.mockEnergiesDrill(3, 10);
        unsafeWindow.shared!.Hero!.energies.drill.next_refresh_ts = 0;
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete unsafeWindow.shared;
        delete pageData.hero_fighter;
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("only looks at the girls while both options are off", async () => {
        const onFight = showPreBattle(girl(1, 200, 250), girl(2, 300, 300), girl(3, 750, 750));
        const page = loadPage();
        await page.run();
        expect(onFight).toHaveBeenCalledTimes(1);
        const row = page.findRow();
        expect(row.text()).toContain("1/3 gain XP, 1 blocked, 1 finished");
        expect(row.attr("title")).toBe("Girl 2: level cap 300\nGirl 3: finished (750)");
        expect(row.attr("style")).toContain("orange");
    });

    it("shows no row and ignores its options while it is off", async () => {
        for (const name of ["Awaken", "Stop"]) setSetting(`autoPentaDrillXp${name}`, "true");
        setSetting("autoPentaDrillXp", "false");
        const onFight = showPreBattle(girl(2, 300, 300));
        const page = loadPage();
        await page.run();
        expect(onFight).toHaveBeenCalledTimes(1);
        expect(page.findRow()).toHaveLength(0);
    });

    it("is not orange when nobody is blocked", async () => {
        showPreBattle(girl(1, 200, 250), girl(3, 750, 750));
        const page = loadPage();
        await page.run();
        expect(page.findRow().attr("style")).toBeUndefined();
    });

    it("fights when the page has no girls", async () => {
        setSetting("autoPentaDrillXpStop", "true");
        const onFight = showPreBattle();
        await loadPage().run();
        expect(onFight).toHaveBeenCalledTimes(1);
    });

    describe("with \"Awaken girls\"", () => {
        beforeEach(() => setSetting("autoPentaDrillXpAwaken", "true"));

        it("goes to the first girl at her cap and does not fight", async () => {
            const onFight = showPreBattle(girl(1, 200, 250), girl(2, 300, 300), girl(3, 750, 750), girl(4, 250, 250));
            await loadPage().run();
            expect(onFight).not.toHaveBeenCalled();
            expect(readTarget()).toBe("/girl/2");
            const run = JSON.parse(readTemp("awakeningRun")!);
            expect(run.girls.map(({ id }: { id: number }) => id)).toEqual([2, 4]);
        });

        it("fights at once when nobody is at her cap", async () => {
            const onFight = showPreBattle(girl(1, 200, 250), girl(3, 750, 750));
            await loadPage().run();
            expect(onFight).toHaveBeenCalledTimes(1);
            expect(readTemp("awakeningRun")).toBeNull();
        });

        it.each([
            ["fights when she was refused before", 0, 300, true],
            ["tries her again after 6 hours", 6 * HOUR, 300, false],
            ["tries her again at another cap", 0, 350, false],
        ])("%s", async (_what, passedMs, cap, isFighting) => {
            sessionStorage.setItem("HHAuto_Temp_awakeningRefusals",
                JSON.stringify({ 2: { atMs: NOW - passedMs, cap: 300, text: "10/40 sun" } }));
            const onFight = showPreBattle(girl(2, cap, cap));
            await loadPage().run();
            expect(onFight).toHaveBeenCalledTimes(isFighting ? 1 : 0);
        });

        it("names the reason of the refusal", async () => {
            sessionStorage.setItem("HHAuto_Temp_awakeningRefusals",
                JSON.stringify({ 2: { atMs: NOW, cap: 300, text: "10/40 sun" } }));
            showPreBattle(girl(2, 300, 300));
            const page = loadPage();
            await page.run();
            expect(page.findRow().attr("title")).toBe("Girl 2: 10/40 sun");
        });
    });

    describe("with \"Stop if a girl gains no XP\"", () => {
        beforeEach(() => setSetting("autoPentaDrillXpStop", "true"));

        it.each([["at her cap", 300, 300], ["at the last level", 750, 750]])(
            "does not fight with a girl %s and looks again in half an hour", async (_what, level, cap) => {
                const onFight = showPreBattle(girl(1, 200, 250), girl(2, level, cap));
                const page = loadPage();
                await page.run();
                expect(onFight).not.toHaveBeenCalled();
                expect(page.isReady()).toBe(false);
                expect(page.getSecondsLeft("nextPentaDrillTime")).toBe(1800);
            });

        it("keeps drills that overflow", async () => {
            sessionStorage.setItem("HHAuto_Temp_paranoiaSpendings", JSON.stringify({ dataType: "Map", value: [["drill", 2]] }));
            showPreBattle(girl(2, 300, 300));
            const page = loadPage();
            await page.run();
            expect(page.isReady()).toBe(false);
            setSetting("autoPentaDrillXpStop", "false");
            expect(page.isReady()).toBe(true);
        });

        it("fights when every girl gains experience", async () => {
            const onFight = showPreBattle(girl(1, 200, 250), girl(2, 299, 300));
            await loadPage().run();
            expect(onFight).toHaveBeenCalledTimes(1);
        });

        it("awakens first", async () => {
            setSetting("autoPentaDrillXpAwaken", "true");
            showPreBattle(girl(2, 300, 300));
            const page = loadPage();
            await page.run();
            expect(readTarget()).toBe("/girl/2");
            expect(page.getTimer("nextPentaDrillTime")).toBe(-1);
        });
    });
});
