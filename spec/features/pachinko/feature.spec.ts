import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const GREAT = "nextPachinkoTime";
const MYTHIC = "nextPachinko2Time";
const EQUIPMENT = "nextPachinkoEquipTime";

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "pachinko",
        ...changes,
    };
}

// The page navigation can be scheduled once per page load, so each test loads the script anew.
// The block is asked the way the scheduler asks it, through the pipeline.
function loadPage() {
    jest.resetModules();
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const kick = jest.fn();
    const { setAutoLoopKick } = require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
    setAutoLoopKick(kick);
    const block = pipeline.find(({ name }) => name === "handlePachinko")!;
    return {
        kick,
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        /** Runs the block to its end; what it has scheduled for later is still open then. */
        run: async () => {
            const context = makeContext();
            const run = block.steps[0].fn(context);
            // 400 ms after each click on a tile, a second one when the page has
            // not switched, and 100 ms after the pull.
            await jest.advanceTimersByTimeAsync(doTilesSwitch ? 500 : 900);
            const result = await run;
            return { isBusy: context.busy, isOk: result.ok, action: context.lastActionPerformed };
        },
        /** The labels and values of the pachinko rows of the status panel. */
        renderRows: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").toArray()
                .map((row) => [$(row).find(".pInfoLabel").text(), $(row).find(".pInfoValue").text()].join(" "))
                .filter((text) => text.includes("Pachinko"));
        },
        ...timers,
    };
}

/** Whether the page shows a pachinko when its tile is clicked. */
let doTilesSwitch = true;

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;

const TYPES = ["great", "mythic", "equipment"];

/** The pachinko page, showing another pachinko. Notes the clicks with the time since NOW. */
function showPachinko({ countdown = "3h 20m", hasFreePull = true } = {}): string[] {
    MockHelper.mockDomain("www.hentaiheroes.com", "pachinko.html");
    MockHelper.mockPage("pachinko",
        TYPES.map((type) => `<div class="game-simple-block" type-pachinko="${type}">
            <div class="${type}-timer"><span rel="expires">${countdown}</span></div></div>`).join("")
        + `<div id="pachinko_whole"><div class="playing-zone" type-panel="epic"></div></div>
           <div id="playzone-replace-info">
             <button class="blue_button_L" data-free="false"></button>
             ${hasFreePull ? `<button class="blue_button_L" data-free="true"></button>` : ""}
           </div>`);
    const clicks: string[] = [];
    const note = (name: string) => clicks.push(`${name} ${Date.now() - NOW}`);
    $(".game-simple-block").on("click", function () {
        const type = $(this).attr("type-pachinko")!;
        note(type);
        if (doTilesSwitch) $(".playing-zone").attr("type-panel", type);
    });
    $("button").on("click", function () { note($(this).attr("data-free") === "true" ? "free pull" : "paid pull"); });
    return clicks;
}

describe("pachinko", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        doTilesSwitch = true;
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        setSetting("autoFreePachinko", "true");
        setSetting("showInfo", "true");
        setSetting("waitforContest", "false");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(15);
        MockHelper.mockBoosterInventory();
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        delete unsafeWindow.shared;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("is ready", () => {
        it("while one of the three free pulls is due", () => {
            const { isReady, setTimer } = loadPage();
            expect(isReady()).toBe(true);
            setTimer(MYTHIC, 60);
            setTimer(GREAT, 60);
            expect(isReady()).toBe(true);
            setTimer(EQUIPMENT, 60);
            expect(isReady()).toBe(false);
        });

        it("not for a pachinko the game does not have", () => {
            // Horny Heroes has the great pachinko only.
            MockHelper.mockDomain("www.hornyheroes.com", "home.html");
            const { isReady, setTimer } = loadPage();
            expect(isReady()).toBe(true);
            setTimer(GREAT, 60);
            expect(isReady()).toBe(false);
        });

        it("not while switched off", () => {
            setSetting("autoFreePachinko", "false");
            expect(loadPage().isReady()).toBe(false);
        });

        it("not while the loop is held, something else runs or the contest is waited for", () => {
            const { isReady } = loadPage();
            expect(isReady({ busy: true })).toBe(false);
            expect(isReady({ canCollectCompetitionActive: false })).toBe(false);
            expect(isReady({ lastActionPerformed: "quest" })).toBe(false);
            expect(isReady({ lastActionPerformed: "pachinko" })).toBe(true);
            setTemp("autoLoop", "false");
            expect(isReady()).toBe(false);
        });
    });

    it("goes to the pachinko page first", async () => {
        const { run, getTimer, kick } = loadPage();
        expect(await run()).toEqual({ isBusy: true, isOk: true, action: "pachinko" });
        expect(readTarget()).toBe("/pachinko.html");
        expect(getTimer(MYTHIC)).toBe(-1);
        expect(kick).not.toHaveBeenCalled();
    });

    describe("on the page", () => {
        it("opens the pachinko, takes the free pull and comes back when the countdown ends", async () => {
            const clicks = showPachinko();
            const { run, getSecondsLeft, getTimer } = loadPage();

            expect(await run()).toEqual({ isBusy: true, isOk: true, action: "pachinko" });

            expect(clicks).toEqual(["mythic 0", "free pull 400"]);
            // 3 h 20 min and 1 s on top.
            expect(getSecondsLeft(MYTHIC)).toBe(12001);
            expect(getTimer(GREAT)).toBe(-1);
        });

        it("takes the pulls in the order mythic, great, equipment, one per run", async () => {
            const clicks = showPachinko();
            const { run, getSecondsLeft } = loadPage();
            await run();
            await run();
            await run();
            expect(clicks).toEqual([
                "mythic 0", "free pull 400", "great 500", "free pull 900", "equipment 1000", "free pull 1400",
            ]);
            // Set 1000 and 500 ms before the third.
            expect(getSecondsLeft(EQUIPMENT)).toBe(12001);
            expect(getSecondsLeft(GREAT)).toBeLessThanOrEqual(12001);
            expect(getSecondsLeft(GREAT)).toBeGreaterThan(11999);
        });

        it("clicks the tile a second time when the page has not switched", async () => {
            doTilesSwitch = false;
            const clicks = showPachinko();
            await loadPage().run();
            expect(clicks).toEqual(["mythic 0", "mythic 400", "free pull 800"]);
        });

        it("takes no paid pull when there is no free one, and starts the loop again", async () => {
            const clicks = showPachinko({ hasFreePull: false });
            const { run, getSecondsLeft, kick } = loadPage();
            expect(await run()).toEqual({ isBusy: true, isOk: true, action: "pachinko" });
            expect(clicks).toEqual(["mythic 0"]);
            expect(getSecondsLeft(MYTHIC)).toBe(12001);
            await jest.advanceTimersByTimeAsync(800);
            expect(readTemp("autoLoop")).toBe("true");
            expect(kick).toHaveBeenCalledTimes(1);
        });

        it("looks again in 6 hours without a countdown", async () => {
            showPachinko({ countdown: "" });
            const { run, getSecondsLeft } = loadPage();
            await run();
            // 6 h and 1 s on top.
            expect(getSecondsLeft(MYTHIC)).toBe(21601);
        });

        it("holds the loop for the pull, closes the reward and starts the loop again", async () => {
            showPachinko();
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L">OK</button></div>`);
            const closed = jest.fn();
            $("#rewards_popup button").on("click", closed);
            const { run, kick } = loadPage();

            await run();
            expect(readTemp("autoLoop")).toBe("false");

            await jest.advanceTimersByTimeAsync(299);
            expect(closed).not.toHaveBeenCalled();
            expect(readTemp("autoLoop")).toBe("false");
            await jest.advanceTimersByTimeAsync(1);
            expect(closed).toHaveBeenCalledTimes(1);
            expect(readTemp("autoLoop")).toBe("true");

            await jest.advanceTimersByTimeAsync(499);
            expect(kick).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(1);
            expect(kick).toHaveBeenCalledTimes(1);
        });

        it("goes on with the next pachinko when one fails, and leaves the failed one for 6 hours", async () => {
            const clicks = showPachinko();
            $(`[type-pachinko="mythic"]`).on("click", () => { throw new Error("broken"); });
            const { run, getSecondsLeft } = loadPage();
            expect(await run()).toEqual({ isBusy: true, isOk: true, action: "pachinko" });
            expect(clicks).toEqual(["mythic 0", "great 0", "free pull 400"]);
            // Set 500 ms ago: 6 h and 1 s on top.
            expect(getSecondsLeft(MYTHIC)).toBeGreaterThan(21599);
            expect(getSecondsLeft(GREAT)).toBe(12001);
        });

        it("is not busy when every pachinko fails, and the loop goes on", async () => {
            showPachinko();
            $(".game-simple-block").on("click", () => { throw new Error("broken"); });
            const { run, isReady } = loadPage();
            expect(await run()).toEqual({ isBusy: false, isOk: true, action: "pachinko" });
            expect(readTemp("autoLoop")).toBe("true");
            expect(isReady()).toBe(false);
        });

        it("starts the loop again when the reward cannot be closed", async () => {
            showPachinko();
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L">OK</button></div>`);
            $("#rewards_popup button").on("click", () => { throw new Error("broken"); });
            const { run, kick } = loadPage();
            await run();
            await jest.advanceTimersByTimeAsync(800);
            expect(readTemp("autoLoop")).toBe("true");
            expect(kick).toHaveBeenCalledTimes(1);
        });
    });

    describe("the status panel", () => {
        it("shows a row for each timer that is set", () => {
            const { renderRows, setTimer } = loadPage();
            expect(renderRows()).toEqual([]);
            setTimer(MYTHIC, 60);
            setTimer(EQUIPMENT, 120);
            setTimer(GREAT, 180);
            expect(renderRows()).toEqual([
                "Great Pachinko 03:00", "Mythic Pachinko 01:00", "Equipment Pachinko 02:00",
            ]);
        });

        it("shows none while switched off", () => {
            setSetting("autoFreePachinko", "false");
            const { renderRows, setTimer } = loadPage();
            setTimer(GREAT, 180);
            expect(renderRows()).toEqual([]);
        });
    });
});
