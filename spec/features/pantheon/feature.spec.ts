import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "home",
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
    const block = pipeline.find(({ name }) => name === "handlePantheon")!;
    return {
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        run: async () => {
            const context = makeContext();
            const result = await block.steps[0].fn(context);
            return { isBusy: context.busy, isOk: result.ok };
        },
        /** The row of the status panel, null when there is none. */
        renderRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").filter((_i, row) => $(row).text().startsWith("Pantheon"))[0] ?? null;
        },
        ...timers,
    };
}

function setWorship(amount: number, secondsToNext = 0) {
    MockHelper.mockEnergiesWorship(amount, 10);
    unsafeWindow.shared!.Hero!.energies.worship.next_refresh_ts = secondsToNext;
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const isNavigating = () => readTemp("autoLoop") === "false";
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;
const readGoals = () => JSON.parse(readTemp("dailyGoalsList") ?? "[]");

function openDailyGoal() {
    setSetting("autoDailyGoals", "true");
    setTemp("dailyGoalsList", JSON.stringify([{ anchor: "/pantheon.html", progress_data: { current: 0, max: 5 } }]));
}

const planSpending = (points: number) =>
    setTemp("paranoiaSpendings", JSON.stringify({ dataType: "Map", value: [["worship", points]] }));

function showPantheon(href = "/pantheon-pre-battle.html?id_opponent=7") {
    MockHelper.mockDomain("www.hentaiheroes.com", "pantheon.html");
    MockHelper.mockPage("pantheon", `<div id="pantheon_tab_container"><div class="bottom-container">
        <a class="blue_button_L pantheon-pre-battle-btn" href="${href}"></a></div></div>`);
}

/** The pre-battle page of temple 7 with the fight button of the given temple. */
function showPreBattle(buttonTemple: number) {
    MockHelper.mockDomain("www.hentaiheroes.com", "pantheon-pre-battle.html", "?id_opponent=7");
    MockHelper.mockPage("pantheon-pre-battle", `<div id="pre-battle"><div class="battle-buttons">
        <button class="green_button_L battle-action-button pantheon-single-battle-button" data-pantheon-id="${buttonTemple}"></button>
        </div></div>`);
    const onClick = jest.fn();
    $("button").on("click", onClick);
    return onClick;
}

describe("pantheon", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        setSetting("autoPantheon", "true");
        setSetting("showInfo", "true");
        setSetting("waitforContest", "false");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        // The pantheon opens at level 15.
        MockHelper.mockHeroLevel(15);
        MockHelper.mockBoosterInventory();
        setWorship(3);
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("is ready", () => {
        it("with worship and without a timer", () => {
            expect(loadPage().isReady()).toBe(true);
        });

        it("not while switched off, unless a daily goal asks for it", () => {
            setSetting("autoPantheon", "false");
            const { isReady } = loadPage();
            expect(isReady()).toBe(false);
            openDailyGoal();
            expect(isReady()).toBe(true);
        });

        it("not below the level that opens the pantheon", () => {
            MockHelper.mockHeroLevel(14);
            setWorship(3);
            expect(loadPage().isReady()).toBe(false);
        });

        it("not while the timer runs, unless worship is to be spent before the rest", () => {
            const { isReady, setTimer } = loadPage();
            setTimer("nextPantheonTime", 600);
            expect(isReady()).toBe(false);
            planSpending(1);
            expect(isReady()).toBe(true);
        });

        it("also without worship once the timer has run out, to set it anew", () => {
            setWorship(0);
            expect(loadPage().isReady()).toBe(true);
        });

        it("not while the loop is off, busy, or waiting for a contest", () => {
            const { isReady } = loadPage();
            expect(isReady({ busy: true })).toBe(false);
            expect(isReady({ canCollectCompetitionActive: false })).toBe(false);
            setTemp("autoLoop", "false");
            expect(isReady()).toBe(false);
        });

        it("not while another feature is acting", () => {
            const { isReady } = loadPage();
            expect(isReady({ lastActionPerformed: "season" })).toBe(false);
            expect(isReady({ lastActionPerformed: "pantheon" })).toBe(true);
        });
    });

    describe("going to fight", () => {
        it("goes to the pantheon first", async () => {
            const { run, getTimer } = loadPage();
            expect(await run()).toEqual({ isBusy: true, isOk: true });
            expect(readTarget()).toBe("/pantheon.html");
            expect(getTimer("nextPantheonTime")).toBe(-1);
        });

        it("goes on to the temple of the button and counts the fight for the daily goal", async () => {
            openDailyGoal();
            showPantheon();
            expect((await loadPage().run()).isBusy).toBe(true);
            expect(readTarget()).toBe("/pantheon-pre-battle.html");
            expect(readGoals()[0].progress_data.current).toBe(1);
            expect(readTemp("PantheonHumanLikeRun")).toBeNull();
        });

        it("notes that a run has begun when there is a run threshold", async () => {
            setSetting("autoPantheonRunThreshold", "3");
            showPantheon();
            await loadPage().run();
            expect(readTemp("PantheonHumanLikeRun")).toBe("true");
        });

        it.each([
            { name: "the button names no temple", show: () => showPantheon("/pantheon-pre-battle.html") },
            { name: "there is no button", show: () => MockHelper.mockPage("pantheon") },
        ])("goes home for half an hour when $name, also before the rest", async ({ show }) => {
            planSpending(2);
            show();
            const { run, isReady, getSecondsLeft } = loadPage();
            expect(await run()).toEqual({ isBusy: true, isOk: true });
            expect(readTarget()).toBe("/home.html");
            expect(getSecondsLeft("nextPantheonTime")).toBe(1800);
            setTemp("autoLoop", "true");
            expect(isReady()).toBe(false);
        });

        it("starts the fight and holds the loop", async () => {
            const onClick = showPreBattle(7);
            expect((await loadPage().run()).isBusy).toBe(true);
            expect(onClick).toHaveBeenCalledTimes(1);
            expect(readTemp("autoLoop")).toBe("false");
            expect(readTemp("LastPageCalled")).toBeNull();
        });

        it("goes home for half an hour and stays switched on when the temple has no fight button", async () => {
            const onClick = showPreBattle(8);
            const { run, getSecondsLeft } = loadPage();
            expect((await run()).isBusy).toBe(true);
            expect(onClick).not.toHaveBeenCalled();
            expect(localStorage.getItem("HHAuto_Setting_autoPantheon")).toBe("true");
            expect(getSecondsLeft("nextPantheonTime")).toBe(1800);
            expect(readTarget()).toBe("/home.html");
        });
    });

    describe("without a fight", () => {
        it("comes back when worship refills", async () => {
            setWorship(0, 500);
            const { run, getSecondsLeft } = loadPage();
            expect(await run()).toEqual({ isBusy: false, isOk: true });
            // 500 and at least 10 on top.
            expect(getSecondsLeft("nextPantheonTime")).toBe(510);
            expect(isNavigating()).toBe(false);
        });

        it("comes back in a quarter of an hour when the page does not say when", async () => {
            setWorship(0, 0);
            const { run, getSecondsLeft } = loadPage();
            await run();
            expect(getSecondsLeft("nextPantheonTime")).toBe(900);
        });

        it("ends the run that had begun", async () => {
            setTemp("PantheonHumanLikeRun", "true");
            setWorship(0, 500);
            await loadPage().run();
            expect(readTemp("PantheonHumanLikeRun")).toBe("false");
        });

        it("keeps the worship below the threshold", async () => {
            setSetting("autoPantheonThreshold", "3");
            setWorship(3, 500);
            const { run, getSecondsLeft } = loadPage();
            expect((await run()).isBusy).toBe(false);
            expect(getSecondsLeft("nextPantheonTime")).toBe(510);
        });

        it("waits for a booster when the player only wants boosted fights", async () => {
            setSetting("autoPantheonBoostedOnly", "true");
            setWorship(3, 500);
            expect((await loadPage().run()).isBusy).toBe(false);
            MockHelper.mockBoosterInventory({ normal: [{ identifier: "B1" }] });
            const { run, clearTimer } = loadPage();
            clearTimer("nextPantheonTime");
            expect((await run()).isBusy).toBe(true);
        });
    });

    describe("the status row", () => {
        it("shows the worship and the timer", () => {
            const { renderRow, setTimer } = loadPage();
            setTimer("nextPantheonTime", 60);
            const row = renderRow()!;
            expect($(".pInfoLabel", row).text()).toBe("Pantheon 3/10");
            expect($(".pInfoValue", row).text()).toBe("01:00");
            expect(row.getAttribute("style")).toBeNull();
        });

        it("shows the thresholds, and that worship is saved up to the run threshold", () => {
            setSetting("autoPantheonThreshold", "1");
            setSetting("autoPantheonRunThreshold", "4");
            const { renderRow } = loadPage();
            expect($(".pInfoLabel", renderRow()!).text()).toBe("Pantheon 3/10 (1<3<=4)");
            expect($(".pInfoValue", renderRow()!).text()).toBe("Wait run threshold");
            setWorship(4);
            expect($(".pInfoValue", renderRow()!).text()).toBe("No timer");
        });

        it("is red while the booster is missing", () => {
            setSetting("autoPantheonBoostedOnly", "true");
            const { renderRow } = loadPage();
            const row = renderRow()!;
            expect($(".pInfoLabel", row).text()).toBe("Pantheon 3/10 no booster");
            expect(row.getAttribute("style")).toBe("color:red!important;");
            expect(row.getAttribute("title")).toBe("no booster");
        });

        it("is there for the switch or for a daily goal", () => {
            setSetting("autoPantheon", "false");
            const { renderRow } = loadPage();
            expect(renderRow()).toBeNull();
            openDailyGoal();
            expect(renderRow()).not.toBeNull();
        });

        it("is not there in a game without a pantheon", () => {
            MockHelper.mockDomain("www.hornyheroes.com", "home.html");
            expect(loadPage().renderRow()).toBeNull();
        });
    });
});
