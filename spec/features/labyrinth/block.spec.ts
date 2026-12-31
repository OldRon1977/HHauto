import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The walk through the labyrinth, asked through the pipeline: when the block
// starts and what its step does on each page. The choice on the board is in
// board.spec.ts, the team editor in teamEditor.spec.ts.

const NOW = 1_800_000_000_000;
const TIMER = "nextLabyrinthTime";
const AUTO_LOOP = "HHAuto_Temp_autoLoop";
const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readAutoLoop = () => sessionStorage.getItem(AUTO_LOOP);

// Loading the script anew stands for a page load.
function loadPage() {
    jest.resetModules();
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const { restoreTimers, setTimer, getSecondsLeft } = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    restoreTimers();
    const block = pipeline.find(({ name }) => name === "handleLabyrinth")!;
    const makeContext = (changes: Partial<AutoLoopContext> = {}): AutoLoopContext => ({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "labyrinth", ...changes,
    });
    return {
        setTimer,
        readTimer: () => getSecondsLeft(TIMER),
        canStart: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        /** Runs the step to its end and tells whether the block is busy. */
        runBlock: async () => {
            const context = makeContext();
            let isDone = false;
            const run = block.steps[0].fn(context).finally(() => { isDone = true; });
            for (let i = 0; i < 1200 && !isDone; i++) await jest.advanceTimersByTimeAsync(100);
            expect(await run).toEqual({ ok: true });
            return context.busy;
        },
        /** The row of the status panel: label, value and style. */
        readRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            const row = $("#pInfo li").filter((_i, li) => $(".pInfoLabel", li).text() === "Labyrinth");
            return row.length === 0 ? null : [$(".pInfoValue", row).text(), row.attr("style") ?? ""];
        },
    };
}

/** The buttons and hexes clicked, by their id or rel. */
let clicks: string[] = [];
function showPage(page: string, body: string, search = "") {
    MockHelper.mockDomain("www.hentaiheroes.com", `${page}.html`, search);
    MockHelper.mockPage(page, body);
}
const noteClick = (event: { currentTarget: HTMLElement }) => {
    const element = $(event.currentTarget);
    clicks.push(element.attr("id") ?? element.attr("rel") ?? element.attr("class")!);
};
const showLabyrinth = (body: string) => { showPage("labyrinth", body); };

const popup = (id: string) => `<div id="${id}"><button class="blue_button_L" rel="close ${id}">OK</button></div>`;
const CLEARED = `<div class="cleared-labyrinth-container"></div>`;
const SWEEP = `<button id="sweeping-floor">Sweep</button>`;

/** The board with one row left: the hex the script has to take, on floor 1. */
const hex = (type: string, power = 0) => `
    <div id="labyrinth-tabs"><div class="tab-switcher-fade-in"><span class="floor-number-text">1</span></div></div>
    <div class="floor-container"><div id="row_11" key="11" class="row-hex-container"><div id="hex_1" class="hex-container">
        <div class="clickable-hex" rel="hex" hex_id="1" hex_type="${type}"></div>
        <img class="hex-type ${type}" hex_id="1">
        ${power > 0 ? `<div class="opponent-power"><div class="opponent-power-text" data-power="${power}"></div></div>` : ""}
    </div></div></div>`;
const BOSS = hex("opponent_boss", 16159915);

const readNavigation = () => {
    const target = sessionStorage.getItem("HHAuto_Temp_LastPageCalled");
    return target ? JSON.parse(target).page : null;
};
const expectSeconds = (seconds: number, min: number, max: number) => {
    // The step ends up to a second after it has set the timer.
    expect(seconds).toBeGreaterThanOrEqual(min - 1);
    expect(seconds).toBeLessThanOrEqual(max);
};

describe("the block of the labyrinth", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    beforeAll(() => { loadPage(); });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem(AUTO_LOOP, "true");
        clicks = [];
        MockHelper.mockHeroLevel(100);
        unsafeWindow.girl_squad = [{ remaining_ego_percent: 100 }, { remaining_ego_percent: 80 }];
        setSetting("autoLabyrinth", "true");
        setSetting("showInfo", "true");
        $(document).on("click", ".clickable-hex, button", noteClick as never);
        showLabyrinth(BOSS);
    });

    afterEach(() => {
        $(document).off("click");
        jest.clearAllTimers();
        jest.useRealTimers();
        HTMLElement.prototype.getClientRects = savedRects;
        document.body.innerHTML = "";
        unsafeWindow.girl_squad = undefined;
        restoreLocation();
    });

    describe("starts", () => {
        it("while it is switched on and its timer has run out", () => {
            const page = loadPage();
            expect(page.canStart()).toBe(true);
            page.setTimer(TIMER, 60);
            expect(page.canStart()).toBe(false);
            jest.setSystemTime(NOW + 61_000);
            expect(page.canStart()).toBe(true);
            setSetting("autoLabyrinth", "false");
            expect(page.canStart()).toBe(false);
        });

        it("not while a contest is awaited or another action goes on", () => {
            const page = loadPage();
            expect(page.canStart({ canCollectCompetitionActive: false })).toBe(false);
            expect(page.canStart({ lastActionPerformed: "troll" })).toBe(false);
            expect(page.canStart({ lastActionPerformed: "labyrinth" })).toBe(true);
        });

        it("not in a game without a labyrinth", () => {
            MockHelper.mockDomain("www.hornyheroes.com");
            const page = loadPage();
            expect(page.canStart()).toBe(false);
            expect(page.readRow()).toBeNull();
        });
    });

    describe("the row of the status panel", () => {
        it("shows the timer while the labyrinth is switched on", () => {
            const page = loadPage();
            expect(page.readRow()).toEqual(["No timer", ""]);
            page.setTimer(TIMER, 90);
            expect(page.readRow()).toEqual(["01:30", ""]);
            setSetting("autoLabyrinth", "false");
            expect(page.readRow()).toBeNull();
        });
    });

    it("goes to the labyrinth from any other page", async () => {
        showPage("home", "");
        expect(await loadPage().runBlock()).toBe(true);
        expect(readNavigation()).toBe("/labyrinth.html");
    });

    describe("on the entrance", () => {
        const CONFIRM = `<div id="labyrinth_confirm_difficulty"><button class="blue_button_L" rel="confirm"></button></div>`;
        /** The difficulties the player may choose. */
        const showEntrance = (...open: string[]) => {
            showPage("labyrinth-entrance", ["easy", "normal", "hard"].map((name) =>
                `<button class="difficulty-button difficulty-${name}" rel="${name}" ${open.includes(name) ? "" : "disabled"}></button>`).join("") + CONFIRM);
        };

        it.each([
            { setting: undefined, chosen: "easy" },
            { setting: "0", chosen: "easy" },
            { setting: "1", chosen: "normal" },
            { setting: "2", chosen: "hard" },
        ])("takes the difficulty of the menu: $setting", async ({ setting, chosen }) => {
            if (setting) setSetting("autoLabyDifficultyIndex", setting);
            showEntrance("easy", "normal", "hard");
            expect(await loadPage().runBlock()).toBe(true);
            expect(clicks).toEqual([chosen, "confirm"]);
        });

        it("takes the only open one, whatever the menu says", async () => {
            setSetting("autoLabyDifficultyIndex", "2");
            showEntrance("easy");
            expect(await loadPage().runBlock()).toBe(true);
            expect(clicks).toEqual(["easy", "confirm"]);
        });

        it("leaves the choice to the player when the wanted one is closed", async () => {
            setSetting("autoLabyDifficultyIndex", "2");
            showEntrance("easy", "normal");
            const page = loadPage();
            expect(await page.runBlock()).toBe(false);
            expect(clicks).toEqual([]);
            expectSeconds(page.readTimer(), 600, 700);
        });
    });

    it("lets the game choose the squad and confirms it", async () => {
        showPage("labyrinth-pool-select", `<button class="blue_button_L" rel="labyrinth_auto_assign"></button>
            <button class="blue_button_L" rel="labyrinth_team_confirmation"></button>`);
        expect(await loadPage().runBlock()).toBe(true);
        expect(clicks).toEqual(["labyrinth_auto_assign", "labyrinth_team_confirmation"]);
    });

    describe("on the labyrinth", () => {
        it("enters the chosen hex and holds the loop", async () => {
            expect(await loadPage().runBlock()).toBe(true);
            expect(clicks).toEqual(["hex"]);
            expect(readAutoLoop()).toBe("false");
        });

        it.each(["rewards_popup", "labyrinth_reward_popup", "confirmation_popup", "heal_girl_labyrinth_popup"])("closes %s first", async (id) => {
            showLabyrinth(BOSS + popup(id));
            $(`#${id} button`).on("click", () => { setTimeout(() => $(`#${id}`).remove()); });
            await loadPage().runBlock();
            expect(clicks).toEqual([`close ${id}`, "hex"]);
        });

        it("claims one relic and closes nothing before it (#1716)", async () => {
            const relic = (id: string, rarity: string) => `<div class="relic-container ${rarity}-relic"><div class="relic-card-buttons">
                <button class="claim-relic-btn blue_button_L" relic-id="${id}" rel="relic ${id}"></button></div></div>`;
            showLabyrinth(BOSS + `<div id="labyrinth_reward_popup"><div id="reward_holder">
                ${relic("a", "common")}${relic("b", "legendary")}</div></div>`);
            $(".claim-relic-btn").on("click", () => { setTimeout(() => $("#labyrinth_reward_popup").remove()); });
            await loadPage().runBlock();
            expect(clicks).toEqual(["relic b", "hex"]);
        });

        it("goes on with the next hex once the reward of a treasure is closed", async () => {
            showLabyrinth(hex("treasure"));
            let treasures = 0;
            $(".clickable-hex").on("click", () => {
                if (++treasures > 1) return;
                setTimeout(() => {
                    $("#hh_hentai").append(popup("labyrinth_reward_popup"));
                    $("#labyrinth_reward_popup button").on("click", () => { setTimeout(() => $("#labyrinth_reward_popup").remove()); });
                }, 1500);
            });
            expect(await loadPage().runBlock()).toBe(true);
            expect(clicks).toEqual(["hex", "close labyrinth_reward_popup", "hex"]);
        });

        it("backs off for a minute or two from a popup that never closes", async () => {
            showLabyrinth(hex("treasure") + popup("rewards_popup"));
            const page = loadPage();
            expect(await page.runBlock()).toBe(false);
            expect(clicks.filter((name) => name === "hex")).toHaveLength(11);
            expectSeconds(page.readTimer(), 60, 120);
            expect(readAutoLoop()).toBe("true");
        });

        // The step after a treasure is still in the run that has held the loop.
        it.each([
            { title: "the labyrinth is cleared", next: BOSS + CLEARED, isBusy: false },
            { title: "there is no next hex", next: "", isBusy: true },
            { title: "the next hex cannot be entered", next: BOSS.replace("clickable-hex", ""), isBusy: true },
        ])("lets the loop go on when $title after a treasure", async ({ next, isBusy }) => {
            showLabyrinth(hex("treasure"));
            $(".clickable-hex").on("click", () => {
                $("#hh_hentai").append(popup("labyrinth_reward_popup"));
                $("#labyrinth_reward_popup button").on("click", () => { setTimeout(() => { showLabyrinth(next); }); });
            });
            const page = loadPage();
            expect(await page.runBlock()).toBe(isBusy);
            expect(clicks).toEqual(["hex", "close labyrinth_reward_popup"]);
            expect(page.canStart()).toBe(false);
            expect(readAutoLoop()).toBe("true");
        });

        it.each([
            { title: "the hex", body: BOSS, target: ".clickable-hex", hasSweep: "false" },
            { title: "the sweep", body: BOSS + SWEEP, target: "#sweeping-floor", hasSweep: "true" },
        ])("tries again in a minute when the game fails on the click on $title", async ({ body, target, hasSweep }) => {
            setSetting("autoLabySweep", hasSweep);
            showLabyrinth(body);
            $(target).on("click", () => { throw new Error("game"); });
            const page = loadPage();
            expect(await page.runBlock()).toBe(true);
            expectSeconds(page.readTimer(), 60, 70);
            expect(readAutoLoop()).toBe("true");
        });

        it("tries again in a minute when the game fails on closing the reward", async () => {
            showLabyrinth(hex("treasure"));
            $(".clickable-hex").on("click", () => {
                $("#hh_hentai").append(popup("labyrinth_reward_popup"));
                $("#labyrinth_reward_popup button").on("click", () => { throw new Error("game"); });
            });
            const page = loadPage();
            expect(await page.runBlock()).toBe(true);
            expectSeconds(page.readTimer(), 60, 70);
            expect(readAutoLoop()).toBe("true");
        });

        it("tries again in a minute without a next hex", async () => {
            showLabyrinth("");
            const page = loadPage();
            expect(await page.runBlock()).toBe(true);
            expect(clicks).toEqual([]);
            expectSeconds(page.readTimer(), 60, 70);
            expect(readAutoLoop()).toBe("true");
        });

        it.each([
            { title: "two hours after the reset", timer: `<div class="labyrinth-timer"><span rel="expires">1d 2h</span></div>`, seconds: 93_600 },
            // The script's longest pause between two collections, 6 h, and 1 to 3 minutes.
            { title: "hours later when the page does not tell the reset", timer: "", seconds: 21_660, spread: 120 },
        ])("comes back to a cleared one $title", async ({ timer, seconds, spread = 0 }) => {
            showLabyrinth(BOSS + `<div class="cleared-labyrinth-container">${timer}</div>`);
            const page = loadPage();
            expect(await page.runBlock()).toBe(false);
            expect(clicks).toEqual([]);
            expectSeconds(page.readTimer(), seconds + 7200, seconds + spread + 8000);
        });
    });

    describe("with the sweep switched on", () => {
        beforeEach(() => { setSetting("autoLabySweep", "true"); });

        /** The server answers each click after 3 s. */
        const answerSweep = () => {
            $("#sweeping-floor").on("click", () => {
                setTimeout(() => {
                    $("#hh_hentai").append(`<div id="labyrinth_sweeping_preview_popup"><button id="popup_confirm" class="blue_button_L"></button></div>`);
                    $("#popup_confirm").on("click", () => {
                        setTimeout(() => { $("#labyrinth_sweeping_preview_popup, #sweeping-floor").remove(); });
                        setTimeout(() => {
                            $("#hh_hentai").append(popup("labyrinth_reward_popup") + CLEARED);
                            $("#labyrinth_reward_popup button").on("click", () => { setTimeout(() => $("#labyrinth_reward_popup").remove()); });
                        }, 3000);
                    });
                }, 3000);
            });
        };

        it("sweeps the floor, however slow the server is (#1915)", async () => {
            showLabyrinth(BOSS + SWEEP);
            answerSweep();
            expect(await loadPage().runBlock()).toBe(false);
            expect(clicks).toEqual(["sweeping-floor", "popup_confirm", "close labyrinth_reward_popup"]);
            expect(readAutoLoop()).toBe("true");
        });

        it("tries again in a minute when the sweep brings no reward", async () => {
            showLabyrinth(BOSS + SWEEP + `<div id="labyrinth_sweeping_preview_popup"><button id="popup_confirm" class="blue_button_L"></button></div>`);
            const page = loadPage();
            expect(await page.runBlock()).toBe(true);
            expect(clicks).toEqual(["sweeping-floor", "popup_confirm"]);
            expectSeconds(page.readTimer(), 60, 70);
            expect(readAutoLoop()).toBe("true");
        });

        it("tries again in a minute when the preview does not open", async () => {
            showLabyrinth(BOSS + SWEEP);
            const page = loadPage();
            expect(await page.runBlock()).toBe(true);
            expect(clicks).toEqual(["sweeping-floor"]);
            expectSeconds(page.readTimer(), 60, 70);
            expect(readAutoLoop()).toBe("true");
        });

        it("walks while the floor cannot be swept", async () => {
            showLabyrinth(BOSS + SWEEP.replace("button id", "button disabled id"));
            await loadPage().runBlock();
            expect(clicks).toEqual(["hex"]);
        });

        it("does not sweep when the player does not want it", async () => {
            setSetting("autoLabySweep", "false");
            showLabyrinth(BOSS + SWEEP);
            await loadPage().runBlock();
            expect(clicks).toEqual(["hex"]);
        });
    });

    const showPreBattle = (girls: number, button = `<button class="blue_button_L" rel="fight"></button>`) => {
        const places = Array.from({ length: girls }, (_, i) => `<div class="team-member-container" data-girl-id="${i + 1}"></div>`);
        showPage("labyrinth-pre-battle", `<div class="player-panel"><div class="team-hexagon">${places.join("")}</div></div>
            <div id="pre-battle"><div class="buttons-container">${button}</div></div>`, "id_opponent=5");
    };

    describe("before the fight", () => {
        it("fights with a full team and holds the loop", async () => {
            showPreBattle(7);
            expect(await loadPage().runBlock()).toBe(true);
            expect(clicks).toEqual(["fight"]);
            expect(readAutoLoop()).toBe("false");
        });

        it("tries again in a minute without a fight button", async () => {
            showPreBattle(7, "");
            const page = loadPage();
            expect(await page.runBlock()).toBe(true);
            expectSeconds(page.readTimer(), 60, 70);
            expect(readAutoLoop()).toBe("true");
        });

        it("goes to the team editor with places left", async () => {
            showPreBattle(6);
            expect(await loadPage().runBlock()).toBe(true);
            expect(clicks).toEqual([]);
            expect(readNavigation()).toBe("/edit-labyrinth-team.html");
        });

        it("switches the labyrinth off when it cannot read the team", async () => {
            showPreBattle(8);
            expect(await loadPage().runBlock()).toBe(true);
            expect(clicks).toEqual([]);
            expect(localStorage.getItem("HHAuto_Setting_autoLabyrinth")).toBe("false");
        });
    });

    describe("fights that change nothing (#1904)", () => {
        /** One visit of the labyrinth; true when the script enters the hex. */
        const visit = async (board = BOSS) => {
            clicks = [];
            showLabyrinth(board);
            await loadPage().runBlock();
            sessionStorage.setItem(AUTO_LOOP, "true");
            return clicks.includes("hex");
        };
        const fight = async (board = BOSS) => {
            if (!await visit(board)) return false;
            showPreBattle(7);
            await loadPage().runBlock();
            sessionStorage.setItem(AUTO_LOOP, "true");
            return true;
        };
        const fightTimes = async (times: number, board = BOSS) => {
            const fought: boolean[] = [];
            for (let i = 0; i < times; i++) fought.push(await fight(board));
            return fought;
        };

        it("pause the labyrinth for an hour after the third in a row", async () => {
            expect(await fightTimes(3)).toEqual([true, true, true]);
            showLabyrinth(BOSS);
            const page = loadPage();
            clicks = [];
            expect(await page.runBlock()).toBe(false);
            expect(clicks).toEqual([]);
            expectSeconds(page.readTimer(), 3600, 3600);
            // The row says why, on every page.
            const row = loadPage().readRow()!;
            expect(row[0]).toMatch(/^(01:00:00|59:5\d) \(paused: draw\)$/);
            expect(row[1]).toBe("color:yellow!important;");
        });

        it("pause it after a sweep as well, and the loop goes on", async () => {
            await fightTimes(3);
            setSetting("autoLabySweep", "true");
            clicks = [];
            showLabyrinth(BOSS + SWEEP + `<div id="labyrinth_sweeping_preview_popup"><button id="popup_confirm" class="blue_button_L"></button></div>`);
            $("#popup_confirm").on("click", () => {
                $("#hh_hentai").append(popup("labyrinth_reward_popup"));
                $("#labyrinth_reward_popup button").on("click", () => { setTimeout(() => { showLabyrinth(BOSS); }); });
            });
            expect(await loadPage().runBlock()).toBe(false);
            expect(clicks).toEqual(["sweeping-floor", "popup_confirm", "close labyrinth_reward_popup"]);
            expect(readAutoLoop()).toBe("true");
        });

        it("count anew after the pause", async () => {
            await fightTimes(4);
            jest.setSystemTime(Date.now() + 3_601_000);
            expect(loadPage().readRow()).toEqual([expect.not.stringContaining("paused"), ""]);
            expect(await fightTimes(4)).toEqual([true, true, true, false]);
        });

        it("are not counted for a visit without a fight", async () => {
            for (let i = 0; i < 5; i++) expect(await visit()).toBe(true);
            expect(await fightTimes(4)).toEqual([true, true, true, false]);
        });

        it("count anew when the squad has lost health", async () => {
            await fightTimes(3);
            unsafeWindow.girl_squad = [{ remaining_ego_percent: 40 }, { remaining_ego_percent: 80 }];
            expect(await fightTimes(4)).toEqual([true, true, true, false]);
        });

        it.each([
            { title: "the opponent has less power", board: hex("opponent_boss", 15_000_000) },
            { title: "the hex is on another floor", board: BOSS.replace(">1</span>", ">2</span>") },
        ])("count anew when $title", async ({ board }) => {
            await fightTimes(3);
            expect(await fightTimes(4, board)).toEqual([true, true, true, false]);
        });

        it("count anew after a treasure", async () => {
            await fightTimes(3);
            expect(await visit(hex("treasure"))).toBe(true);
            expect(await fightTimes(4)).toEqual([true, true, true, false]);
        });

        it("do not hold back the sweep", async () => {
            await fightTimes(3);
            setSetting("autoLabySweep", "true");
            clicks = [];
            showLabyrinth(BOSS + SWEEP);
            await loadPage().runBlock();
            expect(clicks).toEqual(["sweeping-floor"]);
        });
    });
});
