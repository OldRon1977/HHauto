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
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handleSeasonCollect")!;
    return {
        collect: {
            isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)) === true,
            run: async () => {
                const context = makeContext();
                const result = await block.steps[0].fn(context);
                return { isBusy: context.busy, isOk: result.ok, action: context.lastActionPerformed };
            },
        },
        handlePage: (currentPage: string) => handlePageSpecific(makeContext({ currentPage })),
        /** The row of the status panel about the rewards. */
        readRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            const row = $("#pInfo li").filter((_i, e) => $(".pInfoLabel", e).text() === "Season rewards");
            return row.length > 0 ? $(".pInfoValue", row).text() : undefined;
        },
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const isLoopHeld = () => readTemp("autoLoop") === "false";
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;

const pageData = unsafeWindow as unknown as Record<string, unknown>;

type Half = "open" | "claimed" | "locked";
interface Tier { tier: number, free: Half, pass: Half, freeSlot?: string, passSlot?: string }

const slot = (type: string, amount: number) =>
    `<div class="slot slot_${type}"><div class="amount">${amount}</div></div>`;

const half = (kind: string, state: Half, content: string) =>
    `<div class="reward_wrapper ${kind} ${state === "open" ? "reward_is_claimable" : ""}">${content}
        ${state === "claimed" ? `<span class="tick_s"></span>` : ""}</div>`;

const renderTier = ({ tier, free, pass, freeSlot = slot("gems", 5), passSlot = slot("ticket", 1) }: Tier) =>
    `<div class="rewards_pair" id="pair-${tier}">${half("free_reward", free, freeSlot)}
        <p class="tier_number">${tier}</p>${half("pass_reward", pass, passSlot)}</div>`;

/**
 * The reward page. As in the game, a click on a reward puts it into the
 * preview, and the button there claims it. A preview that is stuck stays at
 * tier 99. Returns what is claimed, as "tier half".
 */
function showRewards(tiers: Tier[], { hasPass = false, secondsToEnd = 5 * DAY, isPreviewStuck = false, extra = "" }:
{ hasPass?: boolean, secondsToEnd?: number | null, isPreviewStuck?: boolean, extra?: string } = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "season.html");
    MockHelper.mockPage("season", `<div id="seasons_tab_container">
        <div class="seasons_controls_holder_global"><div class="seasons_controls_holder">
            <a href="/season-arena.html"><button class="blue_button_L"></button></a></div></div>
        <div class="rewards_seasons_row">${tiers.map(renderTier).join("")}</div>
        <div id="preview_tier"></div><div id="preview_placeholder"></div><button id="claim_btn_s"></button>${extra}</div>`);
    pageData.season_has_pass = hasPass;
    if (secondsToEnd === null) delete pageData.season_sec_untill_event_end;
    else pageData.season_sec_untill_event_end = secondsToEnd;

    const claimed: string[] = [];
    let selected = "";
    $(".rewards_pair .reward_wrapper").on("click", function () {
        const tier = $(this).parent().find(".tier_number").text();
        selected = `${tier} ${$(this).hasClass("free_reward") ? "free" : "pass"}`;
        $("#preview_tier").text(`Tier ${isPreviewStuck ? 99 : tier}`);
        $("#preview_placeholder").empty().append($(this).clone());
    });
    $("#claim_btn_s").on("click", () => { claimed.push(selected); });
    return claimed;
}

const DAY = 24 * 3600;
/** The shortest wait between two collect runs: 6 h and one minute. */
const NEXT_COLLECT = 6 * 3600 + 60;

describe("season rewards", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    // Compiling the whole script takes longer than an async test may.
    beforeAll(() => { loadPage(); });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom cannot navigate and says so.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        // jsdom has no innerText of its own.
        Object.defineProperty(HTMLElement.prototype, "innerText", {
            configurable: true,
            get(this: HTMLElement) { return this.textContent; },
            set(this: HTMLElement, text: string) { this.textContent = text; },
        });
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem("HHAuto_Temp_autoLoop", "true");
        setSetting("showInfo", "true");
        setSetting("waitforContest", "false");
        setSetting("collectAllTimer", "12");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(100);
        MockHelper.mockEnergiesKiss(0, 10);
        MockHelper.mockBoosterInventory();
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete (HTMLElement.prototype as unknown as Record<string, unknown>).innerText;
        delete unsafeWindow.shared;
        delete pageData.season_has_pass;
        delete pageData.season_sec_untill_event_end;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("collecting is ready", () => {
        it("needs the collect switch and a timer that has run out", () => {
            const { collect, setTimer } = loadPage();
            expect(collect.isReady()).toBe(false);
            setSetting("autoSeasonCollect", "true");
            expect(collect.isReady()).toBe(true);
            setTimer("nextSeasonCollectTime", 600);
            expect(collect.isReady()).toBe(false);
        });

        it("waits for the next contest, but the final sweep does not", () => {
            setSetting("waitforContest", "true");
            setSetting("safeSecondsForContest", "120");
            setSetting("autoSeasonCollect", "true");
            const { collect, setTimer } = loadPage();
            // 60 s left of the contest, inside the 120 s of safety time.
            setTimer("contestRemainingTime", 60);
            setTimer("nextContestTime", 600);
            expect(collect.isReady({ canCollectCompetitionActive: false })).toBe(false);
            setSetting("autoSeasonCollectAll", "true");
            expect(collect.isReady({ canCollectCompetitionActive: false })).toBe(true);
        });

        it("opens the final sweep for an unknown end and inside the final window only", () => {
            setSetting("autoSeasonCollectAll", "true");
            const { collect, setTimer } = loadPage();
            expect(collect.isReady()).toBe(true);
            setTimer("SeasonRemainingTime", 2 * DAY);
            expect(collect.isReady()).toBe(false);
            setTimer("SeasonRemainingTime", 3600);
            expect(collect.isReady()).toBe(true);
            setTimer("nextSeasonCollectAllTime", 600);
            expect(collect.isReady()).toBe(false);
        });

        it("not while the loop is off, busy, or another feature is acting", () => {
            setSetting("autoSeasonCollect", "true");
            const { collect } = loadPage();
            expect(collect.isReady({ busy: true })).toBe(false);
            expect(collect.isReady({ lastActionPerformed: "pentaDrill" })).toBe(false);
            expect(collect.isReady({ lastActionPerformed: "season" })).toBe(true);
            sessionStorage.setItem("HHAuto_Temp_autoLoop", "false");
            expect(collect.isReady()).toBe(false);
        });
    });

    describe("collecting", () => {
        beforeEach(() => {
            setSetting("autoSeasonCollect", "true");
            setSetting("autoSeasonCollectablesList", JSON.stringify(["gems"]));
        });

        it("goes to the reward page first", async () => {
            expect(await loadPage().collect.run()).toEqual({ isBusy: true, isOk: true, action: "season" });
            expect(readTarget()).toBe("/season.html");
        });

        it("selects and claims the free rewards on the list one by one, then goes home", async () => {
            const claimed = showRewards([
                { tier: 1, free: "claimed", pass: "open", passSlot: slot("gems", 1) },
                { tier: 2, free: "open", pass: "open" },
                { tier: 3, free: "open", pass: "open", freeSlot: slot("ticket", 1) },
                { tier: 4, free: "open", pass: "open" },
                { tier: 5, free: "locked", pass: "locked" },
            ]);
            const { collect, getTimer } = loadPage();
            expect(await collect.run()).toEqual({ isBusy: true, isOk: true, action: "season" });
            expect(isLoopHeld()).toBe(true);
            // 300 ms for the preview and 500 ms before the click.
            await jest.advanceTimersByTimeAsync(799);
            expect(claimed).toEqual([]);
            await jest.advanceTimersByTimeAsync(1);
            expect(claimed).toEqual(["2 free"]);
            // The next one is selected 1000 ms after the preview was read: 1300 + 300 + 500.
            await jest.advanceTimersByTimeAsync(1299);
            expect(claimed).toEqual(["2 free"]);
            await jest.advanceTimersByTimeAsync(1);
            expect(claimed).toEqual(["2 free", "4 free"]);
            expect(getTimer("nextSeasonCollectTime")).toBe(-1);
            // 1600 + 1000 after the start.
            await jest.advanceTimersByTimeAsync(500);
            expect(getTimer("nextSeasonCollectTime")).toBe(NOW + 2600 + NEXT_COLLECT * 1000);
            expect(readTarget()).toBe("/home.html");
        });

        it("claims each half on its own with the pass", async () => {
            setSetting("autoSeasonCollectablesList", JSON.stringify(["ticket", "girl_shards"]));
            const claimed = showRewards([
                { tier: 1, free: "open", pass: "open" },
                { tier: 2, free: "open", pass: "claimed", freeSlot: `<div class="shards_girl_ico"></div>` },
            ], { hasPass: true });
            await loadPage().collect.run();
            await jest.advanceTimersByTimeAsync(5000);
            expect(claimed).toEqual(["1 pass", "2 free"]);
        });

        it("names the half of every reward it takes in the log", async () => {
            const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
            showRewards([{ tier: 1, free: "open", pass: "claimed" },
                { tier: 2, free: "claimed", pass: "open", passSlot: slot("gems", 1) }], { hasPass: true });
            await loadPage().collect.run();
            const lines = log.mock.calls.map((line) => line.join(" ")).filter((line) => line.includes("Adding for collection"));
            expect(lines.map((line) => /\((free|paid)\)/.exec(line)?.[1])).toEqual(["free", "paid"]);
        });

        it("leaves a reward the preview does not show and goes on to the end", async () => {
            const claimed = showRewards([{ tier: 1, free: "open", pass: "open" }, { tier: 2, free: "open", pass: "open" }],
                { isPreviewStuck: true });
            const { collect, getTimer } = loadPage();
            await collect.run();
            await jest.advanceTimersByTimeAsync(5000);
            expect(claimed).toEqual([]);
            expect(getTimer("nextSeasonCollectTime")).toBe(NOW + 2600 + NEXT_COLLECT * 1000);
            expect(readTarget()).toBe("/home.html");
        });

        it("goes home with both timers set when there is nothing to claim", async () => {
            showRewards([{ tier: 1, free: "claimed", pass: "open", passSlot: slot("gems", 1) }]);
            const { collect, getSecondsLeft } = loadPage();
            expect(await collect.run()).toEqual({ isBusy: false, isOk: true, action: "season" });
            expect(getSecondsLeft("nextSeasonCollectTime")).toBe(NEXT_COLLECT);
            expect(getSecondsLeft("nextSeasonCollectAllTime")).toBe(NEXT_COLLECT);
            expect(getSecondsLeft("SeasonRemainingTime")).toBe(5 * DAY);
            expect(readTarget()).toBe("/home.html");
        });

        it("claims everything with one click in the final window", async () => {
            setSetting("autoSeasonCollectAll", "true");
            const claimed = showRewards([{ tier: 1, free: "open", pass: "open" }],
                { secondsToEnd: 10 * 3600, extra: `<button id="claim-all"></button>` });
            const onClaimAll = jest.fn();
            $("#claim-all").on("click", onClaimAll);
            const { collect, getTimer } = loadPage();
            expect(await collect.run()).toEqual({ isBusy: true, isOk: true, action: "season" });
            await jest.advanceTimersByTimeAsync(499);
            expect(onClaimAll).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(1);
            expect(onClaimAll).toHaveBeenCalledTimes(1);
            expect(getTimer("nextSeasonCollectAllTime")).toBe(NOW + 500 + NEXT_COLLECT * 1000);
            expect(readTarget()).toBeUndefined();
            await jest.advanceTimersByTimeAsync(500);
            expect(readTarget()).toBe("/home.html");
            expect(claimed).toEqual([]);
        });

        it("goes on with the list in the final window when the page has no button for everything", async () => {
            setSetting("autoSeasonCollectAll", "true");
            const claimed = showRewards([{ tier: 1, free: "open", pass: "open" }], { secondsToEnd: 10 * 3600 });
            const { collect, getSecondsLeft } = loadPage();
            await collect.run();
            expect(getSecondsLeft("nextSeasonCollectAllTime")).toBe(NEXT_COLLECT);
            await jest.advanceTimersByTimeAsync(5000);
            expect(claimed).toEqual(["1 free"]);
        });

        it("leaves the final sweep shut while the end is unknown, and looks again later", async () => {
            setSetting("autoSeasonCollect", "false");
            setSetting("autoSeasonCollectAll", "true");
            showRewards([{ tier: 1, free: "open", pass: "open" }],
                { secondsToEnd: null, extra: `<button id="claim-all"></button>` });
            const onClaimAll = jest.fn();
            $("#claim-all").on("click", onClaimAll);
            const { collect } = loadPage();
            expect(await collect.run()).toEqual({ isBusy: false, isOk: true, action: "season" });
            await jest.advanceTimersByTimeAsync(1000);
            expect(onClaimAll).not.toHaveBeenCalled();
            expect(collect.isReady()).toBe(false);
        });

        it("does nothing on the page when only the final sweep is on and its window is closed", async () => {
            setSetting("autoSeasonCollect", "false");
            setSetting("autoSeasonCollectAll", "true");
            const claimed = showRewards([{ tier: 1, free: "open", pass: "open" }]);
            expect(await loadPage().collect.run()).toEqual({ isBusy: false, isOk: true, action: "season" });
            await jest.advanceTimersByTimeAsync(5000);
            expect(claimed).toEqual([]);
            expect(isLoopHeld()).toBe(false);
            expect(readTarget()).toBeUndefined();
        });
    });

    describe("the end of the season", () => {
        it("is read once per page load, and a collect run does not read it again", async () => {
            showRewards([], { secondsToEnd: 9000 });
            const { handlePage, collect, clearTimer, getSecondsLeft, getTimer } = loadPage();
            await handlePage("season");
            expect(getSecondsLeft("SeasonRemainingTime")).toBe(9000);
            clearTimer("SeasonRemainingTime");
            await handlePage("season");
            await collect.run();
            expect(getTimer("SeasonRemainingTime")).toBe(-1);
        });

        it("is read by every collect run while the page handler has not, also over a known one", async () => {
            showRewards([], { secondsToEnd: 9000 });
            const { collect, getSecondsLeft, setTimer } = loadPage();
            setTimer("SeasonRemainingTime", 500);
            await collect.run();
            expect(getSecondsLeft("SeasonRemainingTime")).toBe(9000);
            pageData.season_sec_untill_event_end = 8000;
            await collect.run();
            expect(getSecondsLeft("SeasonRemainingTime")).toBe(8000);
        });

        it("stays as it is when the page does not say it", async () => {
            showRewards([], { secondsToEnd: null });
            const { handlePage, getSecondsLeft, setTimer } = loadPage();
            setTimer("SeasonRemainingTime", 500);
            await handlePage("season");
            expect(getSecondsLeft("SeasonRemainingTime")).toBe(500);
        });

        it("is shown on the tile of the home page while the timer is known", async () => {
            const showHome = () => MockHelper.mockPage("home",
                `<div id="homepage"><a rel="season"><div class="notif-position"><span>Season</span></div></a></div>`);
            const { handlePage, setTimer } = loadPage();
            showHome();
            await handlePage("home");
            await jest.advanceTimersByTimeAsync(500);
            expect($("#HHAutoSeasonTimer")).toHaveLength(0);
            // Half a second passes until it is drawn.
            setTimer("SeasonRemainingTime", 300.5);
            await handlePage("home");
            await jest.advanceTimersByTimeAsync(500);
            expect($("a[rel=season] #HHAutoSeasonTimer").text()).toBe("05:00");
        });

        // The timers live in the session storage of a tab.
        it.each([
            { title: "is shown in a new tab too", secondsToEnd: 9000, badges: 1 },
            { title: "is not shown in a new tab once the season is over", secondsToEnd: 1, badges: 0 },
        ])("$title", async ({ secondsToEnd, badges }) => {
            showRewards([], { secondsToEnd });
            await loadPage().handlePage("season");
            sessionStorage.clear();
            await jest.advanceTimersByTimeAsync(2000);
            const { handlePage } = loadPage();
            MockHelper.mockPage("home",
                `<div id="homepage"><a rel="season"><div class="notif-position"><span>Season</span></div></a></div>`);
            // The first look restores the timer, the second one shows it.
            for (let look = 1; look <= 2; look++) {
                await handlePage("home");
                await jest.advanceTimersByTimeAsync(500);
            }
            expect($("a[rel=season] #HHAutoSeasonTimer")).toHaveLength(badges);
        });
    });

    describe("hiding what is claimed", () => {
        const TIERS: Tier[] = [
            { tier: 1, free: "claimed", pass: "claimed" },
            { tier: 2, free: "claimed", pass: "open" },
            { tier: 3, free: "open", pass: "open" },
        ];
        const readHidden = () => $(".rewards_pair").toArray().filter(e => e.style.display === "none").map(e => e.id);

        beforeEach(() => setSetting("AllMaskRewards", "true"));

        it("hides the tiers of which the free half is claimed", async () => {
            showRewards(TIERS);
            await loadPage().handlePage("season");
            expect(readHidden()).toEqual(["pair-1", "pair-2"]);
            expect($("#pair-1").hasClass("HHaHidden")).toBe(true);
        });

        it("with the pass, hides only the tiers of which both halves are claimed", async () => {
            showRewards(TIERS, { hasPass: true });
            await loadPage().handlePage("season");
            expect(readHidden()).toEqual(["pair-1"]);
        });

        it("hides nothing while switched off, and looks at the switch once per page load", async () => {
            setSetting("AllMaskRewards", "false");
            showRewards(TIERS);
            const { handlePage } = loadPage();
            await handlePage("season");
            setSetting("AllMaskRewards", "true");
            await handlePage("season");
            expect(readHidden()).toEqual([]);
        });

        it("leaves it to another script that hides the claimed ones", async () => {
            showRewards(TIERS, { extra: `<div class="script-hide-claimed"></div>` });
            await loadPage().handlePage("season");
            expect(readHidden()).toEqual([]);
        });
    });

    describe("the recap of open rewards", () => {
        const TIERS: Tier[] = [
            { tier: 1, free: "claimed", pass: "open" },
            { tier: 2, free: "open", pass: "open", passSlot: slot("ticket", 2) },
            { tier: 3, free: "open", pass: "open", freeSlot: slot("gems", 7), passSlot: slot("ticket", 3) },
        ];
        const readRecap = () => $(".seasons_controls_holder_global > #HHSeasonRewards .slot").toArray()
            .map(e => [e.className.match(/slot_\w+/)![0], $(".amount", e).text()]);

        beforeEach(() => setSetting("showRewardsRecap", "true"));

        it("sums the free halves and says in the title how many kinds there are", async () => {
            showRewards(TIERS);
            await loadPage().handlePage("season");
            // 5 + 7
            expect(readRecap()).toEqual([["slot_gems", "12"]]);
            expect($("#HHSeasonRewards h1").text()).toBe("Unclaimed rewards (1)");
        });

        it("sums the pass halves as well with the pass", async () => {
            showRewards(TIERS, { hasPass: true });
            await loadPage().handlePage("season");
            // Tickets: 1 + 2 + 3
            expect(readRecap()).toEqual([["slot_gems", "12"], ["slot_ticket", "6"]]);
            expect($("#HHSeasonRewards h1").text()).toBe("Unclaimed rewards (2)");
        });

        it("is there once, and not while switched off", async () => {
            setSetting("showRewardsRecap", "false");
            showRewards(TIERS);
            const { handlePage } = loadPage();
            await handlePage("season");
            expect($("#HHSeasonRewards")).toHaveLength(0);
            setSetting("showRewardsRecap", "true");
            await handlePage("season");
            await handlePage("season");
            expect($("[id=HHSeasonRewards]")).toHaveLength(1);
            expect($("#HHSeasonRewards h1").text()).toBe("Unclaimed rewards (1)");
        });

        it("hangs 6 px below Find Opponents and follows it", async () => {
            showRewards(TIERS);
            const { handlePage } = loadPage();
            await handlePage("season");
            const place = (element: HTMLElement, box: Record<string, unknown>) => {
                for (const [name, value] of Object.entries(box)) {
                    Object.defineProperty(element, name, { configurable: true, value });
                }
            };
            const container = $("#seasons_tab_container")[0];
            const holder = $(".seasons_controls_holder")[0];
            const recap = $("#HHSeasonRewards")[0];
            const button = $(".blue_button_L")[0];
            place(recap, { offsetParent: container });
            place(holder, { offsetTop: 10, offsetLeft: 5, offsetParent: container });
            place(button, { offsetHeight: 40, offsetTop: 100, offsetLeft: 20, offsetParent: holder });
            await handlePage("season");
            // 40 + 100 + 10 + 6 and 20 + 5
            expect([recap.style.top, recap.style.left]).toEqual(["156px", "25px"]);
            place(button, { offsetTop: 200 });
            await handlePage("season");
            expect(recap.style.top).toBe("256px");
        });
    });

    describe("the status panel", () => {
        it("shows when the final sweep looks again, whether the season fights or not", () => {
            setSetting("autoSeason", "false");
            setSetting("autoSeasonCollectAll", "true");
            const { readRow, setTimer } = loadPage();
            expect(readRow()).toBeUndefined();
            setTimer("nextSeasonCollectAllTime", 60);
            expect(readRow()).toBe("01:00");
            setSetting("autoSeasonCollectAll", "false");
            expect(readRow()).toBeUndefined();
        });
    });
});
