import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = 1_800_000_000_000;
const AUTO_LOOP = "HHAuto_Temp_autoLoop";
const EDITOR_RELOAD = "HHAuto_Temp_labyrinthEditorStuck";
const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);

function makeContext(): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        currentPower: 0,
        canCollectCompetitionActive: true,
        eventIDs: [],
        bossBangEventIDs: [],
        currentPage: "edit-labyrinth-team",
    };
}

// The editor is asked through the page handler and the block. Loading the
// script anew stands for a page load.
function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/Service/AutoLoopPageHandlers") as typeof import("../../../src/Service/AutoLoopPageHandlers");
    const { pipeline } = require("../../../src/Service/Pipeline.config") as typeof import("../../../src/Service/Pipeline.config");
    const { getSecondsLeft } = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handleLabyrinth")!;
    return {
        getSecondsLeft,
        showPage: () => handlePageSpecific(makeContext()),
        /** Runs the block to its end and tells whether it is busy; the longest team takes less than 15 s. */
        runBlock: async (waitMs = 15_000) => {
            const context = makeContext();
            const done = block.steps[0].fn(context);
            await jest.advanceTimersByTimeAsync(waitMs);
            expect(await done).toEqual({ ok: true });
            return context.busy;
        },
    };
}

interface Girl { id: string; type: number; health?: number }

const TANK = 1, MAGE = 2, ATTACK = 3;
const girl = (id: string, type: number, health = 100): Girl => ({ id, type, health });

const HAREM: Girl[] = [
    girl("a1", ATTACK), girl("t1", TANK), girl("m1", MAGE), girl("t2", TANK), girl("a2", ATTACK),
    girl("m2", MAGE), girl("m3", MAGE), girl("t3", TANK), girl("a3", ATTACK), girl("m4", MAGE),
];

/**
 * The team editor: a click on a place and then on a girl puts her there, and
 * the girl who stood there takes her old place, if she had one.
 */
function showEditor({ harem = HAREM, team = [] as (string | null)[], isValidateDisabled = false } = {}) {
    const places: (string | null)[] = Array.from({ length: 7 }, (_, place) => team[place] ?? null);
    const clicks: string[] = [];
    let openPlace = -1;

    MockHelper.mockPage("edit-labyrinth-team", `
        <div id="edit-team-page">
            <div class="boss-bang-panel"></div>
            <div class="player-panel"><div class="team-hexagon">
                ${places.map((_, place) => `<div class="team-member-container selectable" data-team-member-position="${place}"></div>`).join("")}
            </div></div>
            <div class="harem-panel-girls">
                ${harem.map(({ id, type, health }) => `<div class="harem-girl-container" id_girl="${id}">
                    <img class="girl_img" data-new-girl-tooltip='${JSON.stringify({ class: type })}'>
                    <div class="ego-bar-container"><span>${health}%</span></div>
                </div>`).join("")}
            </div>
            <button id="clear-team"></button><button id="auto-fill-team"></button>
            <button id="validate-team" ${isValidateDisabled ? "disabled" : ""}></button>
        </div>`);

    const draw = () => {
        places.forEach((id, place) => {
            const element = $(`.team-member-container[data-team-member-position="${place}"]`);
            if (id === null) element.removeAttr("data-girl-id");
            else element.attr("data-girl-id", id);
        });
        $(".harem-girl-container").each((_i, el) => { $(el).toggleClass("selected", places.includes($(el).attr("id_girl")!)); });
    };
    $(".team-member-container").on("click", (event) => {
        openPlace = Number($(event.currentTarget).attr("data-team-member-position"));
    });
    $(".harem-girl-container").on("click", (event) => {
        const id = $(event.currentTarget).attr("id_girl")!;
        const oldPlace = places.indexOf(id);
        if (oldPlace >= 0) places[oldPlace] = places[openPlace];
        places[openPlace] = id;
        draw();
    });
    $("#clear-team").on("click", () => { clicks.push("clear"); places.fill(null); draw(); });
    $("#auto-fill-team").on("click", () => {
        clicks.push("fill");
        const free = harem.map(({ id }) => id).filter((id) => !places.includes(id));
        places.forEach((id, place) => { if (id === null) places[place] = free.shift() ?? null; });
        draw();
    });
    $("#validate-team").on("click", () => { clicks.push("validate"); });
    draw();
    return {
        clicks,
        /**     front, middle and back row */
        readRows: () => [[places[2], places[3]], [places[1], places[0], places[4]], [places[5], places[6]]],
    };
}

const FULL_TEAM = ["a1", "t1", "m1", "t2", "a2", "m2", "m3"];
const BEST_ROWS = [["t1", "t2"], ["m1", "m2", "m3"], ["a1", "a2"]];
const selectType = (row: string, type: number) => $(`#autoLabyrinthBuild${row}`).val(String(type));
const readLog = async () => {
    // The log is written with a delay.
    await jest.advanceTimersByTimeAsync(1000);
    return JSON.stringify(Object.values(sessionStorage));
};
/** Where the script went, null while it stays; "reload" for the same page. */
const readNavigation = () => {
    if (sessionStorage.getItem(AUTO_LOOP) !== "false") return null;
    const target = sessionStorage.getItem("HHAuto_Temp_LastPageCalled");
    return target ? JSON.parse(target).page : "reload";
};

describe("the labyrinth team editor", () => {
    const savedMenuCommand = GM_registerMenuCommand;
    let menuCommands: Record<string, () => void>;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem(AUTO_LOOP, "true");
        MockHelper.mockDomain("www.hentaiheroes.com", "edit-labyrinth-team.html");
        MockHelper.mockHeroLevel(100);
        setSetting("autoLabyCustomTeamBuilder", "true");
        menuCommands = {};
        window.GM_registerMenuCommand = ((name: string, run: () => void) => { menuCommands[name] = run; }) as typeof GM_registerMenuCommand;
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        $(document).off("ajaxComplete");
        window.GM_registerMenuCommand = savedMenuCommand;
        document.body.innerHTML = "";
    });

    describe("the tools on the page", () => {
        it("offers a girl type per row and a button", async () => {
            showEditor();
            await loadPage().showPage();
            const panel = $(".boss-bang-panel");
            expect(panel.find(".HHMenuItemName").toArray().map((el) => el.textContent)).toEqual(["Back", "Mid", "Front"]);
            expect(panel.find(".tooltipHHtext").first().text()).toBe("Select girl type for back row");
            expect(panel.find("select").first().children().toArray().map((el) => el.textContent)).toEqual(["Tank", "Mage", "Attack"]);
            expect(["Front", "Mid", "Back"].map((row) => $(`#autoLabyrinthBuild${row}`).val())).toEqual(["1", "2", "3"]);
            expect(panel.find("button").text()).toBe("Build team");
        });

        it("stays away while the player does not want it", async () => {
            setSetting("autoLabyCustomTeamBuilder", "false");
            showEditor();
            await loadPage().showPage();
            expect($(".boss-bang-panel").children()).toHaveLength(0);
            expect(menuCommands).toEqual({});
        });

        it("is added once per page load", async () => {
            showEditor();
            const page = loadPage();
            await page.showPage();
            await page.showPage();
            expect($(".boss-bang-panel button")).toHaveLength(1);

            showEditor();
            await page.showPage();
            expect($(".boss-bang-panel button")).toHaveLength(0);
            await loadPage().showPage();
            expect($(".boss-bang-panel button")).toHaveLength(1);
        });

        it("builds the team on a click and holds the loop meanwhile", async () => {
            const editor = showEditor({ team: FULL_TEAM });
            await loadPage().showPage();
            $(".boss-bang-panel button").trigger("click");
            await jest.advanceTimersByTimeAsync(300);
            expect(sessionStorage.getItem(AUTO_LOOP)).toBe("false");
            expect($(".boss-bang-panel button").prop("disabled")).toBe(true);

            await jest.advanceTimersByTimeAsync(15_000);
            expect(editor.readRows()).toEqual(BEST_ROWS);
            expect(editor.clicks).toEqual([]);
            expect(sessionStorage.getItem(AUTO_LOOP)).toBe("true");
            expect($(".boss-bang-panel button").prop("disabled")).toBe(false);
        });

        it("builds the team from the menu of the script manager", async () => {
            const editor = showEditor({ team: FULL_TEAM });
            await loadPage().showPage();
            menuCommands["Build team"]();
            await jest.advanceTimersByTimeAsync(15_000);
            expect(editor.readRows()).toEqual(BEST_ROWS);
        });

        it("fills the empty places first", async () => {
            const editor = showEditor({ team: ["a1", "t1"] });
            await loadPage().showPage();
            menuCommands["Build team"]();
            await jest.advanceTimersByTimeAsync(15_000);
            expect(editor.clicks).toEqual(["fill"]);
            expect(editor.readRows()).toEqual(BEST_ROWS);
        });

        const manyMages = Array.from({ length: 9 }, (_, i) => girl(`m${i + 1}`, MAGE));
        const manyTanks = Array.from({ length: 6 }, (_, i) => girl(`t${i + 1}`, TANK));
        it.each([
            { name: "all rows", harem: manyMages, types: [MAGE, MAGE, MAGE], rows: [["m1", "m2"], ["m3", "m4", "m5"], ["m6", "m7"]] },
            { name: "front and back", harem: [...manyMages, ...manyTanks], types: [TANK, MAGE, TANK], rows: [["t1", "t2"], ["m1", "m2", "m3"], ["t3", "t4"]] },
            { name: "middle and back", harem: [...manyMages, ...manyTanks], types: [TANK, MAGE, MAGE], rows: [["t1", "t2"], ["m1", "m2", "m3"], ["m4", "m5"]] },
        ])("goes on in the list when rows share a type: $name", async ({ harem, types, rows }) => {
            const editor = showEditor({ harem, team: harem.slice(0, 7).map(({ id }) => id) });
            await loadPage().showPage();
            ["Front", "Mid", "Back"].forEach((row, index) => selectType(row, types[index]));
            menuCommands["Build team"]();
            await jest.advanceTimersByTimeAsync(15_000);
            expect(editor.readRows()).toEqual(rows);
        });

        it("takes only girls with more than half of their health", async () => {
            const harem = [girl("t0", TANK, 50), girl("t9", TANK, 51), ...HAREM];
            const editor = showEditor({ harem, team: FULL_TEAM });
            await loadPage().showPage();
            menuCommands["Build team"]();
            await jest.advanceTimersByTimeAsync(15_000);
            expect(editor.readRows()[0]).toEqual(["t9", "t1"]);
        });

        it("passes over a girl whose data cannot be read", async () => {
            const editor = showEditor({ team: FULL_TEAM });
            $("[id_girl='t1'] .girl_img").removeAttr("data-new-girl-tooltip");
            $("[id_girl='m1'] .girl_img").attr("data-new-girl-tooltip", "{");
            await loadPage().showPage();
            menuCommands["Build team"]();
            await jest.advanceTimersByTimeAsync(15_000);
            expect(editor.readRows().slice(0, 2)).toEqual([["t2", "t3"], ["m2", "m3", "m4"]]);
        });
    });

    describe("the walk", () => {
        it("builds the team and validates it", async () => {
            const editor = showEditor();
            expect(await loadPage().runBlock()).toBe(true);
            expect(editor.readRows()).toEqual(BEST_ROWS);
            expect(editor.clicks).toEqual(["fill", "validate"]);
        });

        it("lets the game choose the team unless the player wants the script's", async () => {
            setSetting("autoLabyCustomTeamBuilder", "false");
            const editor = showEditor({ team: ["m4"] });
            expect(await loadPage().runBlock()).toBe(true);
            expect(editor.clicks).toEqual(["clear", "fill", "validate"]);
            expect($(".boss-bang-panel").children()).toHaveLength(0);
        });

        it("rests for hours with fewer than seven girls left", async () => {
            const editor = showEditor({ harem: HAREM.slice(0, 6) });
            const page = loadPage();
            expect(await page.runBlock(0)).toBe(true);
            expect(editor.clicks).toEqual([]);
            expect(readNavigation()).toBe("/home.html");
            const seconds = page.getSecondsLeft("nextLabyrinthTime");
            expect(seconds).toBeGreaterThanOrEqual(5 * 3600 - 1);
            expect(seconds).toBeLessThanOrEqual(7 * 3600);
        });
    });

    describe("a Validate that stays disabled", () => {
        // The game's own choice takes 600 to 1200 ms per run.
        beforeEach(() => { setSetting("autoLabyCustomTeamBuilder", "false"); });
        const showStuckEditor = () => showEditor({ isValidateDisabled: true });

        it("waits a few seconds, a save may be running", async () => {
            showStuckEditor();
            const page = loadPage();
            await page.runBlock(2_000);
            expect(await page.runBlock(10_000)).toBe(true);
            expect(readNavigation()).toBeNull();
            expect(sessionStorage.getItem(EDITOR_RELOAD)).toBeNull();
        });

        it("reloads the editor once, then pauses the labyrinth for half an hour", async () => {
            showStuckEditor();
            const page = loadPage();
            await page.runBlock(16_000);
            expect(await page.runBlock(1_200)).toBe(true);
            expect(readNavigation()).toBe("reload");
            expect(JSON.parse(sessionStorage.getItem(EDITOR_RELOAD)!)).toEqual({ reloadedAt: expect.any(Number) });
            expect(page.getSecondsLeft("nextLabyrinthTime")).toBe(0);

            // The reload brings a fresh page: its own clock starts again.
            sessionStorage.setItem(AUTO_LOOP, "true");
            const reloaded = loadPage();
            await reloaded.runBlock(16_000);
            expect(readNavigation()).toBeNull();
            expect(await reloaded.runBlock(1_200)).toBe(false);
            expect(readNavigation()).toBe("/home.html");
            expect(sessionStorage.getItem(EDITOR_RELOAD)).toBeNull();
            const seconds = reloaded.getSecondsLeft("nextLabyrinthTime");
            expect(seconds).toBeGreaterThan(29 * 60);
            expect(seconds).toBeLessThanOrEqual(30 * 60);
        });

        it.each([
            { minutes: 9, target: "/home.html" },
            { minutes: 11, target: "reload" },
        ])("goes to $target when the last reload was $minutes minutes ago", async ({ minutes, target }) => {
            showStuckEditor();
            sessionStorage.setItem(EDITOR_RELOAD, JSON.stringify({ reloadedAt: NOW - minutes * 60_000 }));
            const page = loadPage();
            await page.runBlock(16_000);
            await page.runBlock(1_200);
            expect(readNavigation()).toBe(target);
        });

        it("logs why the game refused to save the team, and who stands where", async () => {
            showStuckEditor();
            const page = loadPage();
            await page.runBlock(16_000);
            const answer = (data: string, success: boolean) => $(document).trigger("ajaxComplete", [
                { status: 200, responseJSON: { success, error: `answer to ${data}` } }, { data },
            ]);
            answer("action=other", false);
            expect(await readLog()).not.toContain("team save refused");
            answer("action=edit_team&x=1", false);
            expect(await readLog()).toContain("Labyrinth team save refused: HTTP 200");
            await page.runBlock(1_200);
            const log = await readLog();
            expect(log).toContain("slots 0:a1,1:t1,2:m1,3:t2,4:a2,5:m2,6:m3, button disabled");
            expect(log).toContain("answer to action=edit_team&x=1");
        });

        it("is forgotten once the labyrinth opens again", async () => {
            sessionStorage.setItem(EDITOR_RELOAD, JSON.stringify({ reloadedAt: NOW }));
            MockHelper.mockPage("labyrinth", `<div class="cleared-labyrinth-container"></div>`);
            await loadPage().runBlock();
            expect(sessionStorage.getItem(EDITOR_RELOAD)).toBeNull();
        });
    });
});
