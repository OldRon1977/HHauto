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

// What the script does once per page load is remembered in its modules, so each test loads it anew.
// Everything is asked the way the loop asks it.
function loadPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const { leaveBattlePage } = require("../../../src/app/battlePages") as typeof import("../../../src/app/battlePages");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const useBlock = (id: string) => {
        const block = pipeline.find(({ name }) => name === id)!;
        return {
            isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)) === true,
            run: async () => {
                const context = makeContext();
                const result = await block.steps[0].fn(context);
                return { isBusy: context.busy, isOk: result.ok };
            },
        };
    };
    return {
        fight: useBlock("handlePentaDrill"),
        collect: useBlock("handlePentaDrillCollect"),
        handlePage: (currentPage: string) => handlePageSpecific(makeContext({ currentPage })),
        leaveBattle: () => leaveBattlePage("penta-drill-battle"),
        /** The rows of the status panel that are about the penta drill. */
        renderRows: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").filter((_i, row) => $(row).text().startsWith("Penta Drill")).toArray();
        },
        ...timers,
    };
}

function setDrill(amount: number, secondsToNext = 0) {
    MockHelper.mockEnergiesDrill(amount, 10);
    unsafeWindow.shared!.Hero!.energies.drill.next_refresh_ts = secondsToNext;
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const isLoopHeld = () => readTemp("autoLoop") === "false";
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
/** The address of a link the script follows; only the log has it. */
const readFollowedLink = () => /safeNavigateHref: (\S+) in/.exec(readLog())?.[1];

const planSpending = (points: number) =>
    setTemp("paranoiaSpendings", JSON.stringify({ dataType: "Map", value: [["drill", points]] }));

const pageData = unsafeWindow as unknown as Record<string, unknown>;

const opponentCard = (id: number, href: string) => `<div class="opponent-info-container" id="card-${id}">
    <div class="change-team-container"><a href="${href}"></a></div></div>`;

const preBattle = (id: number) => `/penta-drill-pre-battle?id_opponent=${id}`;

/** The arena with three opponents, of which 1002 is the weakest. */
function showArena(cards = [1001, 1002, 1003].map(id => opponentCard(id, preBattle(id))).join("")) {
    MockHelper.mockDomain("www.hentaiheroes.com", "penta-drill-arena.html");
    MockHelper.mockPage("penta_drill_arena", cards);
    pageData.opponents_list = [[1001, 500], [1002, 90], [1003, 1000]].map(([id, power]) =>
        ({ player: { id_fighter: id, nickname: `Player_${id}`, total_power: power } }));
}

function showPreBattle(isDisabled = false) {
    MockHelper.mockDomain("www.hentaiheroes.com", "/penta-drill-pre-battle", "?id_opponent=1002");
    MockHelper.mockPage("penta_drill_pre_battle", `<button id="perform_opponent" ${isDisabled ? "disabled" : ""}></button>`);
    const onClick = jest.fn();
    $("#perform_opponent").on("click", onClick);
    return onClick;
}

const slot = (type: string, amount: number) =>
    `<div class="slot slot_${type}"><div class="amount">${amount}</div></div>`;

/** A tier with gems on the free half and tickets on the pass half. */
const tier = (id: number, gems: number, tickets: number, isOpen = true) => {
    const state = isOpen ? "reward_is_claimable" : "";
    return `<div class="rewards_pair">
        <div class="free_reward ${state}">${slot("gems", gems)}</div>
        <div class="pass_reward ${state}">${slot("ticket", tickets)}</div>
        ${isOpen ? `<button class="btn_claim" rel="claim" tier="${id}"></button>` : ""}</div>`;
};

/** The reward page; without a time the game says nothing about the end. */
function showRewards(tiers: string, { hasPass = false, secondsToEnd }: { hasPass?: boolean, secondsToEnd?: number } = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "penta-drill.html");
    MockHelper.mockPage("penta_drill", `<div id="rewards_tab_container"><div class="pd-controls"></div>
        <div class="rewards_container_penta_drill">${tiers}</div></div>`);
    pageData.penta_drill_data = {
        progression: { has_pass: hasPass ? 1 : 0 },
        cycle_data: { seconds_until_event_end: secondsToEnd },
    };
    const claimed: string[] = [];
    $("button[rel='claim']").on("click", function () { claimed.push(this.getAttribute("tier")!); });
    return claimed;
}

const DAY = 24 * 3600;
/** The shortest wait between two collect runs: 6 h and one minute. */
const NEXT_COLLECT = 6 * 3600 + 60;

describe("penta drill", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom cannot navigate and says so.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        setSetting("autoPentaDrill", "true");
        setSetting("showInfo", "true");
        setSetting("waitforContest", "false");
        setSetting("collectAllTimer", "12");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(100);
        MockHelper.mockBoosterInventory();
        setDrill(3);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete unsafeWindow.shared;
        delete pageData.opponents_list;
        delete pageData.penta_drill_data;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("the fight is ready", () => {
        it("with drills and without a timer", () => {
            expect(loadPage().fight.isReady()).toBe(true);
        });

        it("not while switched off", () => {
            setSetting("autoPentaDrill", "false");
            expect(loadPage().fight.isReady()).toBe(false);
        });

        it("not while the timer runs, unless drills are to be spent before the rest", () => {
            const { fight, setTimer } = loadPage();
            setTimer("nextPentaDrillTime", 600);
            expect(fight.isReady()).toBe(false);
            planSpending(1);
            expect(fight.isReady()).toBe(true);
        });

        it("also without drills once the timer has run out, to set it anew", () => {
            setDrill(0);
            expect(loadPage().fight.isReady()).toBe(true);
        });

        it("not while the loop is off, busy, or waiting for a contest", () => {
            const { fight } = loadPage();
            expect(fight.isReady({ busy: true })).toBe(false);
            expect(fight.isReady({ canCollectCompetitionActive: false })).toBe(false);
            setTemp("autoLoop", "false");
            expect(fight.isReady()).toBe(false);
        });

        it("not while another feature is acting", () => {
            const { fight } = loadPage();
            expect(fight.isReady({ lastActionPerformed: "season" })).toBe(false);
            expect(fight.isReady({ lastActionPerformed: "pentaDrill" })).toBe(true);
        });
    });

    describe("going to fight", () => {
        it("goes to the arena first", async () => {
            const { fight, getTimer } = loadPage();
            expect(await fight.run()).toEqual({ isBusy: true, isOk: true });
            expect(readTarget()).toBe("/penta-drill-arena.html");
            expect(getTimer("nextPentaDrillTime")).toBe(-1);
        });

        it("goes on to the weakest opponent and marks it", async () => {
            showArena();
            expect(await loadPage().fight.run()).toEqual({ isBusy: true, isOk: true });
            expect(readFollowedLink()).toBe("/penta-drill-pre-battle?id_opponent=1002");
            expect($("#powerLevelScouterChosen").closest(".opponent-info-container").attr("id")).toBe("card-1002");
            expect(readTemp("PentaDrillHumanLikeRun")).toBeNull();
        });

        it("notes that a run has begun when there is a run threshold", async () => {
            setSetting("autoPentaDrillRunThreshold", "3");
            showArena();
            await loadPage().fight.run();
            expect(readTemp("PentaDrillHumanLikeRun")).toBe("true");
        });

        it.each([
            { name: "there is no opponent", prepare: () => { showArena(""); pageData.opponents_list = []; } },
            { name: "the page has no list of opponents", prepare: () => { showArena(""); delete pageData.opponents_list; } },
            { name: "the weakest opponent has no link", prepare: () => showArena(opponentCard(1001, preBattle(1001))) },
        ])("waits half an hour when $name", async ({ prepare }) => {
            prepare();
            const { fight, getSecondsLeft } = loadPage();
            expect(await fight.run()).toEqual({ isBusy: true, isOk: true });
            expect(getSecondsLeft("nextPentaDrillTime")).toBe(1800);
            expect(readFollowedLink()).toBeUndefined();
        });

        it("starts the fight and holds the loop", async () => {
            const onClick = showPreBattle();
            const { fight, getTimer } = loadPage();
            expect(await fight.run()).toEqual({ isBusy: true, isOk: true });
            expect(onClick).toHaveBeenCalledTimes(1);
            expect(isLoopHeld()).toBe(true);
            expect(getTimer("nextPentaDrillTime")).toBe(-1);
        });

        it("waits half an hour when the fight button is disabled", async () => {
            const onClick = showPreBattle(true);
            const { fight, getSecondsLeft } = loadPage();
            expect(await fight.run()).toEqual({ isBusy: true, isOk: true });
            expect(onClick).not.toHaveBeenCalled();
            expect(getSecondsLeft("nextPentaDrillTime")).toBe(1800);
            expect(isLoopHeld()).toBe(false);
        });
    });

    describe("without a fight", () => {
        it("comes back when the drills refill", async () => {
            setDrill(0, 500);
            const { fight, getSecondsLeft } = loadPage();
            expect(await fight.run()).toEqual({ isBusy: false, isOk: true });
            // 500 and at least 10 on top.
            expect(getSecondsLeft("nextPentaDrillTime")).toBe(510);
            expect(isLoopHeld()).toBe(false);
        });

        it("comes back in a quarter of an hour when no point is on its way", async () => {
            setDrill(0, 0);
            const { fight, getSecondsLeft } = loadPage();
            await fight.run();
            expect(getSecondsLeft("nextPentaDrillTime")).toBe(900);
        });

        it("ends the run that had begun", async () => {
            setTemp("PentaDrillHumanLikeRun", "true");
            setDrill(0, 500);
            await loadPage().fight.run();
            expect(readTemp("PentaDrillHumanLikeRun")).toBe("false");
        });

        it("keeps the drills of the threshold", async () => {
            setSetting("autoPentaDrillThreshold", "3");
            setDrill(3, 500);
            expect((await loadPage().fight.run()).isBusy).toBe(false);
            setDrill(4, 500);
            const { fight, clearTimer } = loadPage();
            clearTimer("nextPentaDrillTime");
            expect((await fight.run()).isBusy).toBe(true);
        });

        it("saves drills up to the run threshold, and spends them in a run", async () => {
            setSetting("autoPentaDrillRunThreshold", "4");
            expect((await loadPage().fight.run()).isBusy).toBe(false);
            setTemp("PentaDrillHumanLikeRun", "true");
            const { fight, clearTimer } = loadPage();
            clearTimer("nextPentaDrillTime");
            expect((await fight.run()).isBusy).toBe(true);
        });

        it("waits for a booster when the player only wants boosted fights; a mythic one does not count", async () => {
            setSetting("autoPentaDrillBoostedOnly", "true");
            MockHelper.mockBoosterInventory({ mythic: ["MB1"] });
            expect((await loadPage().fight.run()).isBusy).toBe(false);
            MockHelper.mockBoosterInventory({ normal: [{ identifier: "B1" }] });
            const { fight, clearTimer } = loadPage();
            clearTimer("nextPentaDrillTime");
            expect((await fight.run()).isBusy).toBe(true);
        });

        it("spends drills before the rest without a booster and below the threshold", async () => {
            setSetting("autoPentaDrillBoostedOnly", "true");
            setSetting("autoPentaDrillThreshold", "5");
            planSpending(1);
            expect((await loadPage().fight.run()).isBusy).toBe(true);
        });
    });

    describe("after the fight", () => {
        const readDelay = () => /GotoPage : \/penta-drill-arena\.html in (\d+)ms/.exec(readLog())?.[1];

        it.each([
            { delay: null, expected: "6000" },
            { delay: "10", expected: "10000" },
            { delay: "2", expected: "6000" },
            { delay: "21", expected: "6000" },
            { delay: "4.5", expected: "6000" },
            { delay: "", expected: "6000" },
        ])("goes back to the arena after $expected ms for a delay of $delay", ({ delay, expected }) => {
            if (delay !== null) setSetting("autoPentaDrillDelay", delay);
            MockHelper.mockPage("penta-drill-battle");
            loadPage().leaveBattle();
            expect(readDelay()).toBe(expected);
        });

        it("stays on the battle page while switched off", () => {
            setSetting("autoPentaDrill", "false");
            MockHelper.mockPage("penta-drill-battle");
            loadPage().leaveBattle();
            expect(readTarget()).toBeUndefined();
        });
    });

    describe("collecting is ready", () => {
        it("needs the collect switch and a timer that has run out", () => {
            const { collect, setTimer } = loadPage();
            expect(collect.isReady()).toBe(false);
            setSetting("autoPentaDrillCollect", "true");
            expect(collect.isReady()).toBe(true);
            setTimer("nextPentaDrillCollectTime", 600);
            expect(collect.isReady()).toBe(false);
        });

        it("waits for the next contest, but the final sweep does not", () => {
            setSetting("waitforContest", "true");
            setSetting("safeSecondsForContest", "120");
            setSetting("autoPentaDrillCollect", "true");
            const { collect, setTimer } = loadPage();
            // 60 s left of the contest, inside the 120 s of safety time.
            setTimer("contestRemainingTime", 60);
            setTimer("nextContestTime", 600);
            expect(collect.isReady({ canCollectCompetitionActive: false })).toBe(false);
            setSetting("autoPentaDrillCollectAll", "true");
            expect(collect.isReady({ canCollectCompetitionActive: false })).toBe(true);
        });

        it("opens the final sweep for an unknown end and inside the final window only", () => {
            setSetting("autoPentaDrillCollectAll", "true");
            const { collect, setTimer } = loadPage();
            expect(collect.isReady()).toBe(true);
            setTimer("pentaDrillRemainingTime", 2 * DAY);
            expect(collect.isReady()).toBe(false);
            setTimer("pentaDrillRemainingTime", 3600);
            expect(collect.isReady()).toBe(true);
            setTimer("nextPentaDrillCollectAllTime", 600);
            expect(collect.isReady()).toBe(false);
        });

        it("not while another feature is acting", () => {
            setSetting("autoPentaDrillCollect", "true");
            const { collect } = loadPage();
            expect(collect.isReady({ lastActionPerformed: "season" })).toBe(false);
            expect(collect.isReady({ lastActionPerformed: "pentaDrill" })).toBe(true);
        });
    });

    describe("collecting", () => {
        beforeEach(() => {
            setSetting("autoPentaDrillCollect", "true");
            setSetting("autoPentaDrillCollectablesList", JSON.stringify(["gems"]));
        });

        it("goes to the reward page first", async () => {
            expect(await loadPage().collect.run()).toEqual({ isBusy: true, isOk: true });
            expect(readTarget()).toBe("/penta-drill.html");
        });

        it("claims the tiers of which the free half is on the list, then goes home", async () => {
            const claimed = showRewards(tier(1, 5, 1) + tier(2, 7, 1) + tier(3, 9, 1, false), { secondsToEnd: 5 * DAY });
            const { collect, getTimer } = loadPage();
            expect(await collect.run()).toEqual({ isBusy: true, isOk: true });
            expect(isLoopHeld()).toBe(true);
            // Per tier the wait for the answer, up to 2 s for a popup and the pause.
            await jest.advanceTimersByTimeAsync(10_000);
            expect(claimed).toEqual(["1", "2"]);
            expect(getTimer("nextPentaDrillCollectTime")).toBeGreaterThan(NOW + NEXT_COLLECT * 1000);
            expect(readTarget()).toBe("/home.html");
        });

        it("with the pass, needs both halves on the list", async () => {
            const claimed = showRewards(tier(1, 5, 1), { hasPass: true, secondsToEnd: 5 * DAY });
            await loadPage().collect.run();
            expect(claimed).toEqual([]);
            setSetting("autoPentaDrillCollectablesList", JSON.stringify(["gems", "ticket"]));
            const { collect, clearTimer } = loadPage();
            clearTimer("nextPentaDrillCollectTime");
            await collect.run();
            expect(claimed).toEqual(["1"]);
        });

        it("goes home with both timers set when there is nothing to claim", async () => {
            showRewards(tier(1, 5, 1, false), { secondsToEnd: 5 * DAY });
            const { collect, getSecondsLeft } = loadPage();
            expect(await collect.run()).toEqual({ isBusy: false, isOk: true });
            expect(getSecondsLeft("nextPentaDrillCollectTime")).toBe(NEXT_COLLECT);
            expect(getSecondsLeft("nextPentaDrillCollectAllTime")).toBe(NEXT_COLLECT);
            expect(getSecondsLeft("pentaDrillRemainingTime")).toBe(5 * DAY);
            expect(readTarget()).toBe("/home.html");
        });

        it("claims everything with one click in the final window", async () => {
            setSetting("autoPentaDrillCollectAll", "true");
            const claimed = showRewards(tier(1, 5, 1) + `<button id="claim-all"></button>`, { secondsToEnd: 10 * 3600 });
            const onClaimAll = jest.fn();
            $("#claim-all").on("click", onClaimAll);
            const { collect, getTimer } = loadPage();
            expect(await collect.run()).toEqual({ isBusy: true, isOk: true });
            await jest.advanceTimersByTimeAsync(1000);
            expect(onClaimAll).toHaveBeenCalledTimes(1);
            expect(claimed).toEqual([]);
            // Set by the click, 500 ms after the start.
            expect(getTimer("nextPentaDrillCollectAllTime")).toBe(NOW + 500 + NEXT_COLLECT * 1000);
            expect(readTarget()).toBe("/home.html");
        });

        it("goes on with the list in the final window when the page has no button for everything", async () => {
            setSetting("autoPentaDrillCollectAll", "true");
            const claimed = showRewards(tier(1, 5, 1), { secondsToEnd: 10 * 3600 });
            const { collect, getSecondsLeft } = loadPage();
            await collect.run();
            expect(claimed).toEqual(["1"]);
            expect(getSecondsLeft("nextPentaDrillCollectAllTime")).toBe(NEXT_COLLECT);
        });

        it("leaves the final sweep shut while the end is unknown, and looks again later", async () => {
            setSetting("autoPentaDrillCollect", "false");
            setSetting("autoPentaDrillCollectAll", "true");
            showRewards(tier(1, 5, 1) + `<button id="claim-all"></button>`);
            const onClaimAll = jest.fn();
            $("#claim-all").on("click", onClaimAll);
            const { collect } = loadPage();
            expect(await collect.run()).toEqual({ isBusy: false, isOk: true });
            await jest.advanceTimersByTimeAsync(1000);
            expect(onClaimAll).not.toHaveBeenCalled();
            expect(collect.isReady()).toBe(false);
        });

        it("does nothing on the page when only the final sweep is on and its window is closed", async () => {
            setSetting("autoPentaDrillCollect", "false");
            setSetting("autoPentaDrillCollectAll", "true");
            const claimed = showRewards(tier(1, 5, 1), { secondsToEnd: 5 * DAY });
            expect(await loadPage().collect.run()).toEqual({ isBusy: false, isOk: true });
            expect(claimed).toEqual([]);
            expect(readTarget()).toBeUndefined();
        });
    });

    describe("the arena page", () => {
        const countMarks = () => $("[id=powerLevelScouterChosen]").length;

        it("shows the opponent the script would choose, once", async () => {
            setSetting("showCalculatePower", "true");
            showArena();
            const { handlePage } = loadPage();
            await handlePage("penta_drill_arena");
            await handlePage("penta_drill_arena");
            expect(countMarks()).toBe(1);
            expect($("#card-1002 #powerLevelScouterChosen")).toHaveLength(1);
        });

        it("shows nothing while the power display is off", async () => {
            setSetting("showCalculatePower", "false");
            showArena();
            await loadPage().handlePage("penta_drill_arena");
            expect(countMarks()).toBe(0);
        });

        it("leaves the script able to choose an opponent afterwards", async () => {
            setSetting("showCalculatePower", "true");
            showArena();
            const { handlePage, fight } = loadPage();
            await handlePage("penta_drill_arena");
            await fight.run();
            expect(readFollowedLink()).toBe("/penta-drill-pre-battle?id_opponent=1002");
        });
    });

    describe("the reward page", () => {
        const readRecap = () => $("#rewards_tab_container .pd-controls #HHPentaDrillRewards .slot").toArray()
            .map(e => [e.className.match(/slot_\w+/)![0], $(".amount", e).text()]);

        it("sums what is left to claim, the pass half only with the pass", async () => {
            setSetting("showRewardsRecap", "true");
            const TIERS = tier(1, 5, 1) + tier(2, 7, 2) + tier(3, 100, 100, false);
            showRewards(TIERS);
            await loadPage().handlePage("penta_drill");
            // 5 + 7
            expect(readRecap()).toEqual([["slot_gems", "12"]]);
            showRewards(TIERS, { hasPass: true });
            await loadPage().handlePage("penta_drill");
            // Tickets: 1 + 2
            expect(readRecap()).toEqual([["slot_gems", "12"], ["slot_ticket", "3"]]);
        });

        it("shows the sum once, and not while the recap is off", async () => {
            setSetting("showRewardsRecap", "false");
            showRewards(tier(1, 5, 1));
            const { handlePage } = loadPage();
            await handlePage("penta_drill");
            expect($("[id=HHPentaDrillRewards]")).toHaveLength(0);
            setSetting("showRewardsRecap", "true");
            await handlePage("penta_drill");
            await handlePage("penta_drill");
            expect($("[id=HHPentaDrillRewards]")).toHaveLength(1);
        });

        it("reads the end once per page load, and a collect run does not read it again", async () => {
            setSetting("showRewardsRecap", "false");
            showRewards("", { secondsToEnd: 9000 });
            const { handlePage, collect, clearTimer, getSecondsLeft, getTimer } = loadPage();
            await handlePage("penta_drill");
            expect(getSecondsLeft("pentaDrillRemainingTime")).toBe(9000);
            clearTimer("pentaDrillRemainingTime");
            await handlePage("penta_drill");
            await collect.run();
            expect(getTimer("pentaDrillRemainingTime")).toBe(-1);
        });

        it("leaves a collect run reading the end while the page handler has not, and keeps a known end", async () => {
            showRewards("", { secondsToEnd: 9000 });
            const { collect, clearTimer, getSecondsLeft, setTimer } = loadPage();
            await collect.run();
            clearTimer("pentaDrillRemainingTime");
            await collect.run();
            expect(getSecondsLeft("pentaDrillRemainingTime")).toBe(9000);
            setTimer("pentaDrillRemainingTime", 500);
            await collect.run();
            expect(getSecondsLeft("pentaDrillRemainingTime")).toBe(500);
        });
    });

    describe("the status panel", () => {
        const readLabel = (row: HTMLElement) => $(".pInfoLabel", row).text();
        const readValue = (row: HTMLElement) => $(".pInfoValue", row).text();

        it("shows the drills and the timer", () => {
            const { renderRows, setTimer } = loadPage();
            setTimer("nextPentaDrillTime", 60);
            const rows = renderRows();
            expect(rows).toHaveLength(1);
            expect(readLabel(rows[0])).toBe("Penta Drill 3/10");
            expect(readValue(rows[0])).toBe("01:00");
            expect(rows[0].getAttribute("style")).toBeNull();
        });

        it("shows the thresholds, and that drills are saved up to the run threshold", () => {
            setSetting("autoPentaDrillThreshold", "1");
            setSetting("autoPentaDrillRunThreshold", "4");
            const { renderRows } = loadPage();
            expect(readLabel(renderRows()[0])).toBe("Penta Drill 3/10 (1<3<=4)");
            expect(readValue(renderRows()[0])).toBe("Wait run threshold");
            setDrill(4);
            expect(readValue(renderRows()[0])).toBe("No timer");
        });

        it("is red while the booster is missing", () => {
            setSetting("autoPentaDrillBoostedOnly", "true");
            const [row] = loadPage().renderRows();
            expect(readLabel(row)).toBe("Penta Drill 3/10 no booster");
            expect(row.getAttribute("style")).toBe("color:red!important;");
            expect(row.getAttribute("title")).toBe("no booster");
        });

        it("shows when the final sweep looks again, below the fight and also without it", () => {
            setSetting("autoPentaDrillCollectAll", "true");
            const { renderRows, setTimer } = loadPage();
            expect(renderRows()).toHaveLength(1);
            setTimer("nextPentaDrillCollectAllTime", 60);
            expect(renderRows().map(readLabel)).toEqual(["Penta Drill 3/10", "Penta Drill rewards"]);
            setSetting("autoPentaDrill", "false");
            const rows = renderRows();
            expect(rows.map(readLabel)).toEqual(["Penta Drill rewards"]);
            expect(readValue(rows[0])).toBe("01:00");
        });
    });
});
