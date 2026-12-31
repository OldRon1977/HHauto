import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { FOUGHT, HERO_ID, leaveLeague, showLeague } from "../../testHelpers/LeaguePage";
import type { LeagueOpponent, LeagueTable } from "../../testHelpers/LeaguePage";
import { MockHelper } from "../../testHelpers/MockHelpers";
import { GREEN, ORANGE, RED } from "../../testHelpers/SeasonArena";
import { storeSpendingPlan } from "../../testHelpers/SpendingPlan";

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

// The script remembers in its modules that a navigation is under way, so each test loads it anew.
// Everything is asked the way the loop asks it.
function loadPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    // The texts of the status row.
    require("../../../src/ui/i18n/en");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { applySlotHold } = require("../../../src/app/schedulerSetup") as typeof import("../../../src/app/schedulerSetup");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const { leaveBattlePage } = require("../../../src/app/battlePages") as typeof import("../../../src/app/battlePages");
    const { flipParanoia } = require("../../../src/app/paranoia") as typeof import("../../../src/app/paranoia");
    const { setAutoLoopKick } = require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handleLeague")!;
    return {
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)) === true,
        /**
         * One run of the block. isHeld: it goes on next tick, before any other
         * block. isIdle: the loop may rest and forgets the last action.
         */
        run: async (currentPage = "leaderboard") => {
            const context = makeContext({ currentPage });
            const result = await block.steps[0].fn(context);
            const held = applySlotHold(result, context.busy, isLoopHeld());
            return { isOk: result.ok, isHeld: held.ok && held.repeat === true, isIdle: context.busy === false };
        },
        leaveBattle: () => leaveBattlePage("league-battle"),
        /** The end of a burst: the first call plans. */
        planSpendings: () => flipParanoia(true),
        setAutoLoopKick,
        /** Seconds until the next look. */
        readWait: () => (timers.getTimer("nextLeaguesTime") - Date.now()) / 1000,
        readRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            const row = $("#pInfo li").filter((_i, e) => $(".pInfoLabel", e).text().startsWith("Leagues"));
            return row.length === 0 ? undefined : {
                label: $(".pInfoLabel", row).text(),
                value: $(".pInfoValue", row).text(),
                hint: row.attr("title"),
            };
        },
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const isLoopHeld = () => readTemp("autoLoop") === "false";
const isRestUnblocked = () => readTemp("paranoiaLeagueBlocked") === "true";
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
/** Where the script goes, with the arguments; only the log has them. */
const readAddress = () => /GotoPage : (\S+) in/.exec(readLog())?.[1];
const fightAgainst = (id: number) => `/league-battle.html?number_of_battles=1&id_opponent=${id}`;

/** The points, and the seconds until the next one. */
function setChallenges(amount: number, secondsToNext?: number) {
    MockHelper.mockEnergiesChallenge(amount, 15);
    Object.assign(unsafeWindow.shared!.Hero!.energies.challenge, { next_refresh_ts: secondsToNext, seconds_per_point: 2100 });
}

/** Answers the fights at once; the calls are the parameters sent. */
function answerFights() {
    const calls: unknown[] = [];
    unsafeWindow.shared!.general = {
        hh_ajax: (params: unknown, onSuccess: unknown) => {
            calls.push(params);
            (onSuccess as (data: unknown) => void)({ hero_changes: { energy_challenge: 2 } });
        },
    };
    return calls;
}

const MINUTE = 60;
const HALF_AN_HOUR = 30 * MINUTE;
const HOLD = { isOk: true, isHeld: true, isIdle: true };
const DONE = { isOk: true, isHeld: false, isIdle: true };
const TWO_FOUGHT = [FOUGHT, FOUGHT, null];

describe("the league fight", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedWidth = Object.getOwnPropertyDescriptor(screen, "width");
    const savedRects = HTMLElement.prototype.getClientRects;
    let heroUpdates: jest.Mock;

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
        Object.defineProperty(screen, "width", { configurable: true, value: 1920 });
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        localStorage.setItem("HHAuto_Temp_autoLoopTimeMili", "1000");
        setSetting("autoLeagues", "true");
        setSetting("autoLeaguesThreshold", "0");
        setSetting("showInfo", "true");
        setSetting("waitforContest", "false");
        // The highest league, and the order of the page.
        setSetting("autoLeaguesSelectedIndex", "8");
        setSetting("autoLeaguesSortIndex", "0");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(100);
        heroUpdates = jest.fn();
        const hero = unsafeWindow.shared!.Hero as unknown as { infos: { id: number }, updates: jest.Mock };
        hero.infos.id = HERO_ID;
        hero.updates = heroUpdates;
        MockHelper.mockBoosterInventory();
        setChallenges(5, 600);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        if (savedWidth) Object.defineProperty(screen, "width", savedWidth);
        else delete (screen as unknown as Record<string, unknown>).width;
        leaveLeague();
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("is ready", () => {
        it("with the switch on and the timer run out, also without the points for a fight", () => {
            const { isReady, setTimer, clearTimer } = loadPage();
            expect(isReady()).toBe(true);
            setChallenges(0, 600);
            expect(isReady()).toBe(true);
            setTimer("nextLeaguesTime", 5);
            expect(isReady()).toBe(false);
            clearTimer("nextLeaguesTime");
            setSetting("autoLeagues", "false");
            expect(isReady()).toBe(false);
        });

        it("only from level 20 on", () => {
            unsafeWindow.shared!.Hero!.infos.level = 19;
            expect(loadPage().isReady()).toBe(false);
            unsafeWindow.shared!.Hero!.infos.level = 20;
            expect(loadPage().isReady()).toBe(true);
        });

        it("whatever the timer says while points would overflow during the rest", () => {
            const { isReady, setTimer } = loadPage();
            setTimer("nextLeaguesTime", 1800);
            storeSpendingPlan({ challenge: 1 });
            expect(isReady()).toBe(true);
            setChallenges(0, 600);
            expect(isReady()).toBe(false);
        });

        it("not while another feature is acting, but while the trolls wait for energy", () => {
            const { isReady } = loadPage();
            expect(isReady({ lastActionPerformed: "season" })).toBe(false);
            expect(isReady({ lastActionPerformed: "league" })).toBe(true);
            // The league spends points of its own (#1708).
            setTemp("trollWaitForEnergy", "true");
            expect(isReady()).toBe(true);
        });

        it("not while the loop is off or busy", () => {
            const { isReady } = loadPage();
            expect(isReady({ busy: true })).toBe(false);
            setTemp("autoLoop", "false");
            expect(isReady()).toBe(false);
        });

        it("also while the script waits for a contest", () => {
            expect(loadPage().isReady({ canCollectCompetitionActive: false })).toBe(true);
        });
    });

    describe("when to fight", () => {
        beforeEach(() => showLeague([{ ego: GREEN, fights: TWO_FOUGHT }], { tier: 3 }));

        it("while there are more points than the threshold", async () => {
            setSetting("autoLeaguesThreshold", "5");
            const { run, readWait, clearTimer } = loadPage();
            expect(await run()).toEqual(DONE);
            // 600 s until the next point and 10 s more.
            expect(readWait()).toBe(610);
            expect(readTarget()).toBeUndefined();

            setSetting("autoLeaguesThreshold", "4");
            clearTimer("nextLeaguesTime");
            await run();
            expect(readAddress()).toBe(fightAgainst(1000));
        });

        it("from the run threshold on, and then down to the threshold", async () => {
            setSetting("autoLeaguesThreshold", "2");
            setSetting("autoLeaguesRunThreshold", "6");
            const { run, clearTimer } = loadPage();
            await run();
            expect(readTarget()).toBeUndefined();
            expect(readTemp("LeagueHumanLikeRun")).not.toBe("true");

            clearTimer("nextLeaguesTime");
            setChallenges(6, 600);
            await run();
            expect(readTarget()).toBe("/league-battle.html");
            expect(readTemp("LeagueHumanLikeRun")).toBe("true");
        });

        describe("with a run going on", () => {
            /** One look at the league with so many points: where it leads. */
            const look = async (points: number) => {
                sessionStorage.removeItem("HHAuto_Temp_LastPageCalled");
                setChallenges(points, 600);
                const { run, clearTimer } = loadPage();
                clearTimer("nextLeaguesTime");
                await run();
                return readTarget();
            };

            beforeEach(() => {
                setSetting("autoLeaguesThreshold", "2");
                setSetting("autoLeaguesRunThreshold", "6");
                setTemp("LeagueHumanLikeRun", "true");
            });

            it("fights down to the threshold and then waits for the run threshold", async () => {
                expect(await look(4)).toBe("/league-battle.html");
                expect(await look(3)).toBe("/league-battle.html");
                expect(await look(3)).toBeUndefined();
                expect(await look(5)).toBeUndefined();
                expect(await look(6)).toBe("/league-battle.html");
                expect(await look(5)).toBe("/league-battle.html");
            });

            it("ends it with the last point when none is kept", async () => {
                setSetting("autoLeaguesThreshold", "0");
                expect(await look(1)).toBe("/league-battle.html");
                expect(await look(1)).toBeUndefined();
            });

            it("ends it when the player has spent the points", async () => {
                expect(await look(2)).toBeUndefined();
                expect(await look(3)).toBeUndefined();
            });

            it("goes on after a pause for a missing booster", async () => {
                setSetting("autoLeaguesBoostedOnly", "true");
                expect(await look(4)).toBeUndefined();
                MockHelper.mockBoosterInventory({ normal: [{ identifier: "B1" }] });
                expect(await look(4)).toBe("/league-battle.html");
            });
        });

        it("spends what would overflow during the rest whatever threshold and booster say", async () => {
            setSetting("autoLeaguesThreshold", "9");
            setSetting("autoLeaguesBoostedOnly", "true");
            storeSpendingPlan({ challenge: 1 });
            await loadPage().run();
            expect(readTarget()).toBe("/league-battle.html");
        });

        it("only with a normal booster when the player wants that", async () => {
            setSetting("autoLeaguesBoostedOnly", "true");
            MockHelper.mockBoosterInventory({ mythic: ["MB1"] });
            const { run, clearTimer } = loadPage();
            await run();
            expect(readTarget()).toBeUndefined();
            MockHelper.mockBoosterInventory({ normal: [{ identifier: "B1" }] });
            clearTimer("nextLeaguesTime");
            await run();
            expect(readTarget()).toBe("/league-battle.html");
        });

        it("waits 15 minutes while the points are full", async () => {
            setSetting("autoLeaguesThreshold", "15");
            setChallenges(15, 0);
            const { run, readWait } = loadPage();
            await run();
            expect(readWait()).toBe(15 * MINUTE);
        });
    });

    describe("the way to a fight", () => {
        it("goes to the league and keeps the slot (#1796)", async () => {
            const { run, readWait } = loadPage();
            expect(await run("home")).toEqual(HOLD);
            expect(readTarget()).toBe("/leagues.html");
            expect(readWait()).toBeLessThan(0);
        });

        // Held there, the block that handles the result never got its turn (#1796).
        it("does nothing on the battle page and leaves the slot to the others", async () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "league-battle.html");
            MockHelper.mockPage("league-battle");
            expect(await loadPage().run("league-battle")).toEqual(DONE);
            expect(readTarget()).toBeUndefined();
            expect(isLoopHeld()).toBe(false);
        });

        it("goes to the fight as if from the page before it, and looks again after 2 s", async () => {
            showLeague([{ ego: GREEN, fights: TWO_FOUGHT }, { ego: GREEN }], { tier: 3 });
            const { run, readWait } = loadPage();
            expect(await run()).toEqual(DONE);
            expect(window.location.pathname + window.location.search).toBe("/leagues-pre-battle.html?id_opponent=1000");
            expect(readWait()).toBe(2);
            expect(isLoopHeld()).toBe(true);
            expect(readAddress()).toBe(fightAgainst(1000));
        });

        it.each([
            ["the next point after the last one", 600, 610],
            ["15 minutes when none is on its way", 0, 15 * MINUTE],
            ["10 s when the page does not say", undefined, 10],
        ])("waits for %s", async (_name, secondsToNext, wait) => {
            setChallenges(1, secondsToNext);
            showLeague([{ ego: GREEN }], { tier: 3 });
            const { run, readWait } = loadPage();
            await run();
            expect(readWait()).toBe(wait);
            expect(readTarget()).toBe("/league-battle.html");
        });
    });

    describe("several fights at once", () => {
        const FIGHTS = { action: "do_battles_leagues", id_opponent: "1000", number_of_battles: 3 };

        it("fights all open ones, closes the popup and reloads the league", async () => {
            showLeague([{ ego: GREEN }], { tier: 3 });
            const calls = answerFights();
            const onClose = jest.fn();
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L">OK</button></div>`);
            $("#rewards_popup button").on("click", onClose);
            const { run, readWait } = loadPage();
            expect(await run()).toEqual(DONE);

            expect(calls).toEqual([FIGHTS]);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(heroUpdates).toHaveBeenCalledWith({ energy_challenge: 2 });
            expect(window.location.pathname).toBe("/leagues.html");
            // Two of the five points are left.
            expect(readWait()).toBe(2);
            expect(readTarget()).toBeUndefined();
            expect(readLog()).toContain("safeReload: scheduled in 300ms");
        });

        it.each([
            ["with its error popup", true, 200],
            ["without an answer in 20 s", false, 20_000],
        ])("waits half an hour and reloads the league when the game refuses them %s", async (_way, hasPopup, delay) => {
            showLeague([{ ego: GREEN }], { tier: 3 });
            storeSpendingPlan({ challenge: 5 });
            unsafeWindow.shared!.general = {
                hh_ajax: () => {
                    if (hasPopup) $("body").append(`<div id="simple_text_popup"></div>`);
                },
            };
            const { run, readWait } = loadPage();
            await run();
            const secondsBefore = readWait();
            await jest.advanceTimersByTimeAsync(delay);
            expect(secondsBefore).toBe(2);
            expect(readWait()).toBe(HALF_AN_HOUR);
            expect(isRestUnblocked()).toBe(true);
            expect(window.location.pathname).toBe("/leagues.html");
            expect(readLog()).toContain("safeReload: scheduled in 300ms");
        });

        it("waits for the next point when they take the last ones", async () => {
            setChallenges(3, 600);
            showLeague([{ ego: GREEN }], { tier: 3 });
            answerFights();
            const { run, readWait } = loadPage();
            await run();
            expect(readWait()).toBe(610);
        });

        it.each<[string, () => void]>([
            ["the points above the threshold are too few", () => setSetting("autoLeaguesThreshold", "3")],
            ["the player wants one fight at a time", () => setSetting("autoLeaguesForceOneFight", "true")],
        ])("fights once when %s", async (_name, prepare) => {
            prepare();
            showLeague([{ ego: GREEN }], { tier: 3 });
            const calls = answerFights();
            await loadPage().run();
            expect(calls).toEqual([]);
            expect(readAddress()).toBe(fightAgainst(1000));
        });
    });

    describe("the choice of the opponent", () => {
        const choose = async (opponents: LeagueOpponent[]) => {
            showLeague(opponents, { tier: 3 });
            setChallenges(2, 600);
            await loadPage().run();
            return readAddress();
        };

        it("takes the first one of the page that is not beaten", async () => {
            expect(await choose([{ ego: GREEN, fights: [FOUGHT, FOUGHT, FOUGHT] }, { ego: RED }, { ego: GREEN }]))
                .toBe(fightAgainst(1001));
        });

        it("takes the power next to 26 when the player sorts by power, also without a setting", async () => {
            // 14, 4 and 5 away.
            const opponents = [{ ego: RED, power: 40 }, { ego: RED, power: 22 }, { ego: RED, power: 31 }];
            setSetting("autoLeaguesSortIndex", "1");
            expect(await choose(opponents)).toBe(fightAgainst(1001));
        });

        describe("by the calculated points", () => {
            const LIST = "LeagueOpponentList";
            const readList = () => JSON.parse(readTemp(LIST) ?? "null");
            const summarize = () => readList()?.opponentsList
                .map((entry: { opponent_id: string, simuPoints: number }) => [String(entry.opponent_id), entry.simuPoints]);
            const storeList = (points: Record<string, number>, expirationDate = NOW + 60_000) => setTemp(LIST, JSON.stringify({
                expirationDate,
                opponentsList: Object.entries(points).map(([id, simuPoints]) =>
                    ({ opponent_id: Number(id), nickname: `Player_${id}`, power: 1, simuPoints, simu: {} })),
            }));

            beforeEach(() => setSetting("autoLeaguesSortIndex", "2"));

            it("takes the most and keeps the calculation for two minutes", async () => {
                expect(await choose([{ ego: RED }, { ego: GREEN }, { ego: ORANGE }])).toBe(fightAgainst(1001));
                expect(summarize()).toEqual([["1001", 25], ["1002", 19], ["1000", 4]]);
                expect(readList().expirationDate).toBe(NOW + 120_000);
            });

            it("uses what is stored, calculates the rest and forgets the beaten ones", async () => {
                storeList({ 1000: 20, 1002: 24, 1003: 25 });
                expect(await choose([{ ego: RED }, { ego: ORANGE }, { ego: RED }, { ego: RED, fights: [FOUGHT, FOUGHT, FOUGHT] }]))
                    .toBe(fightAgainst(1002));
                expect(summarize()).toEqual([["1002", 24], ["1000", 20], ["1001", 19]]);
                expect(readList().expirationDate).toBe(NOW + 60_000);
            });

            it("calculates anew what is stored for longer than two minutes", async () => {
                storeList({ 1000: 20, 1001: 3 }, NOW - 1000);
                expect(await choose([{ ego: RED }, { ego: GREEN }])).toBe(fightAgainst(1001));
                expect(summarize()).toEqual([["1001", 25], ["1000", 4]]);
                expect(readList().expirationDate).toBe(NOW + 120_000);
            });

            it("keeps the order of the page once one calculation fails", async () => {
                expect(await choose([{ ego: RED }, { ego: GREEN, isBroken: true }, { ego: GREEN }])).toBe(fightAgainst(1000));
            });

            it("keeps the order of the page without the hero in the list", async () => {
                showLeague([{ ego: RED }, { ego: GREEN }], { tier: 3 });
                setChallenges(2, 600);
                (unsafeWindow as unknown as { opponents_list: unknown[] }).opponents_list.shift();
                await loadPage().run();
                expect(readAddress()).toBe(fightAgainst(1000));
            });
        });

        it("goes home for half an hour when the page's data lacks an opponent", async () => {
            showLeague([{ ego: GREEN }, { ego: GREEN, isUnknown: true }], { tier: 3 });
            const { run, readWait } = loadPage();
            expect(await run()).toEqual(DONE);
            expect(readWait()).toBe(HALF_AN_HOUR);
            expect(readTarget()).toBe("/home.html");
        });
    });

    describe("without an opponent", () => {
        const BEATEN = [{ ego: GREEN, fights: [FOUGHT, FOUGHT, FOUGHT] }];

        it("waits until 5 minutes before the end of the league and lets the script rest", async () => {
            showLeague(BEATEN, { tier: 3, timeLeft: "2h" });
            const { run, readWait } = loadPage();
            expect(await run()).toEqual(DONE);
            expect(readWait()).toBe(2 * 3600 - 300);
            expect(isRestUnblocked()).toBe(true);
            expect(readTarget()).toBeUndefined();
        });

        it.each([
            { name: "waits for the end in the last 5 minutes", timeLeft: "2m", wait: 120 },
            { name: "waits half an hour when the page names no end", timeLeft: "", wait: HALF_AN_HOUR },
        ])("$name", async ({ timeLeft, wait }) => {
            showLeague(BEATEN, { tier: 3, timeLeft });
            const { run, readWait } = loadPage();
            expect(await run()).toEqual(DONE);
            expect(readWait()).toBe(wait);
        });

        // The reward button of a league that is over.
        const FINISHED = `<div class="forced_info"><button rel="claim">Claim</button></div>`;

        it.each([["true", 1, "/leagues.html"], ["false", 0, undefined]])(
            "after the end of the league looks again in half an hour; collecting: %s", async (isCollecting, clicks, target) => {
                setSetting("autoLeaguesCollect", isCollecting);
                showLeague(BEATEN, { tier: 3, header: FINISHED });
                const onClaim = jest.fn();
                $("button[rel=claim]").on("click", onClaim);
                const { run, readWait } = loadPage();
                await run();
                expect(onClaim).toHaveBeenCalledTimes(clicks);
                expect(readTarget()).toBe(target);
                expect(readWait()).toBe(HALF_AN_HOUR);
            });
    });

    describe("the league to stay in", () => {
        /** A run at place and points of the hero, among 30 players. */
        async function meet(table: LeagueTable) {
            showLeague([{ ego: GREEN }], { size: 30, ...table });
            const calls = answerFights();
            const { run, readWait } = loadPage();
            expect(await run()).toEqual(DONE);
            return { target: readTarget(), isResting: isRestUnblocked(), wait: readWait(), fights: calls.length === 1 ? 3 : 1 };
        }

        const stops = (wait = HALF_AN_HOUR) => ({ target: "/home.html", isResting: true, wait });
        const fightsOnce = { target: "/league-battle.html", isResting: false };
        const fightsAll = { target: undefined, isResting: false, fights: 3 };

        it("waits half an hour when the page does not name the league, and starts the loop again", async () => {
            showLeague([{ ego: GREEN }]);
            const { run, readWait, setAutoLoopKick } = loadPage();
            const kick = jest.fn();
            setAutoLoopKick(kick);
            await run();
            expect(readWait()).toBe(HALF_AN_HOUR);
            expect(isRestUnblocked()).toBe(true);
            expect(readTarget()).toBeUndefined();
            jest.advanceTimersByTime(999);
            expect(kick).not.toHaveBeenCalled();
            jest.advanceTimersByTime(1);
            expect(kick).toHaveBeenCalledTimes(1);
        });

        // The first 20 of 30 go up. A fight may bring 40 points.
        describe("in the chosen league", () => {
            beforeEach(() => setSetting("autoLeaguesSelectedIndex", "2"));

            it.each<[string, LeagueTable, object]>([
                // Place 20 has 4800 points.
                ["40 points below the last place that goes up", { rank: 25, points: 4760 }, stops()],
                ["41 points below", { rank: 25, points: 4759 }, fightsOnce],
                ["three fights could reach it", { rank: 25, points: 4680 }, fightsOnce],
                ["three fights cannot reach it", { rank: 25, points: 4679 }, fightsAll],
                // On place 20 the hero compares with place 21: 4790 points.
                ["on that place, 40 points below the next one", { rank: 20, points: 4750 }, stops()],
                ["on that place, 41 points below the next one", { rank: 20, points: 4749 }, fightsOnce],
                // 15 % of 200 are 30: place 30 has 4700 points.
                ["40 points below in a league of 200", { size: 200, rank: 60, points: 4660 }, stops()],
                ["41 points below in a league of 200", { size: 200, rank: 60, points: 4659 }, fightsOnce],
                // Nobody is on place 20.
                ["fewer players than go up", { size: 10, rank: 5, points: 0 }, stops()],
            ])("%s", async (_name, table, expected) => {
                expect(await meet({ tier: 3, ...table })).toMatchObject(expected);
            });

            it("counts the points per fight the player has set", async () => {
                setSetting("autoLeaguesSecurityThreshold", "25");
                expect(await meet({ tier: 3, rank: 25, points: 4775 })).toMatchObject(stops());
                localStorage.removeItem("HHAuto_Temp_Timers");
                sessionStorage.removeItem("HHAuto_Temp_Timers");
                sessionStorage.removeItem("HHAuto_Temp_LastPageCalled");
                sessionStorage.removeItem("HHAuto_Temp_paranoiaLeagueBlocked");
                expect(await meet({ tier: 3, rank: 25, points: 4774 })).toMatchObject(fightsOnce);
            });

            it("takes 40 points per fight with an empty field", async () => {
                setSetting("autoLeaguesSecurityThreshold", "");
                expect(await meet({ tier: 3, rank: 25, points: 4760 })).toMatchObject(stops());
            });

            it("fights past the limit when the player allows it, but one at a time", async () => {
                setSetting("autoLeaguesAllowWinCurrent", "true");
                expect(await meet({ tier: 3, rank: 25, points: 4760 })).toMatchObject(fightsOnce);
            });

            it("has no limit in the highest league", async () => {
                expect(await meet({ tier: 3, tierCount: 3, rank: 1, points: 9000 })).toMatchObject(fightsAll);
            });
        });

        it("has no limit below the chosen league", async () => {
            setSetting("autoLeaguesSelectedIndex", "3");
            expect(await meet({ tier: 3, rank: 1, points: 9000 })).toMatchObject(fightsAll);
        });

        describe("above the chosen league", () => {
            beforeEach(() => setSetting("autoLeaguesSelectedIndex", "1"));

            it.each<[string, LeagueTable, object]>([
                // Place 17 has 4830 points.
                ["40 points below place 17", { rank: 16, points: 4790 }, stops()],
                ["41 points below place 17", { rank: 16, points: 4789 }, fightsAll],
                // From place 17 on it is place 16: 4840 points.
                ["40 points below place 16", { rank: 17, points: 4800 }, stops()],
                ["41 points below place 16", { rank: 17, points: 4799 }, fightsAll],
                ["fewer than 15 players", { size: 10, rank: 5, points: 0 }, stops()],
                ["in the last hour", { rank: 16, points: 4790, timeLeft: "1h" }, stops(5 * MINUTE)],
                ["just before the last hour", { rank: 16, points: 4790, timeLeft: "1h 1m" }, stops()],
            ])("%s", async (_name, table, expected) => {
                expect(await meet({ tier: 3, ...table })).toMatchObject(expected);
            });

            it("counts one player more on a narrow screen", async () => {
                Object.defineProperty(screen, "width", { configurable: true, value: 1025 });
                // Place 18 has 4820 points.
                expect(await meet({ tier: 3, rank: 17, points: 4780 })).toMatchObject(stops());
                localStorage.removeItem("HHAuto_Temp_Timers");
                sessionStorage.removeItem("HHAuto_Temp_Timers");
                sessionStorage.removeItem("HHAuto_Temp_LastPageCalled");
                sessionStorage.removeItem("HHAuto_Temp_paranoiaLeagueBlocked");
                expect(await meet({ tier: 3, rank: 17, points: 4779 })).toMatchObject(fightsAll);
            });
        });
    });

    describe("after the fight", () => {
        beforeEach(() => {
            MockHelper.mockDomain("www.hentaiheroes.com", "league-battle.html");
            MockHelper.mockPage("league-battle");
        });

        it("leads back to the league after 4 s", () => {
            loadPage().leaveBattle();
            expect(readTarget()).toBe("/leagues.html");
            expect(readLog()).toContain("GotoPage : /leagues.html in 4000ms");
        });

        it("stays when the league is switched off", () => {
            setSetting("autoLeagues", "false");
            loadPage().leaveBattle();
            expect(readTarget()).toBeUndefined();
        });
    });

    describe("before the rest", () => {
        const readPlan = () => readTemp("paranoiaSpendings") ?? "";

        beforeEach(() => {
            setSetting("paranoiaSpendsBefore", "true");
            setTemp("NextSwitch", String(NOW + 21_600_000));
        });

        it("plans the points that would overflow", () => {
            // (21600 s - 600 s) / 2100 s = 10 points more; 5 + 10 - 15 + 1 = 1 too many.
            loadPage().planSpendings();
            expect(readPlan()).toContain(`["challenge",1]`);
        });

        it.each([
            ["switched off", () => setSetting("autoLeagues", "false")],
            ["at its limit", () => setTemp("paranoiaLeagueBlocked", "true")],
            ["one point short of the overflow", () => setChallenges(4, 600)],
        ])("plans none while the league is %s", (_name, prepare) => {
            prepare();
            loadPage().planSpendings();
            expect(readPlan()).not.toContain("challenge");
        });
    });

    describe("the status row", () => {
        it("shows the points and the time to the next look", () => {
            const { readRow, setTimer } = loadPage();
            expect(readRow()).toEqual({ label: "Leagues 5/15", value: "No timer", hint: undefined });
            setTimer("nextLeaguesTime", 90);
            expect(readRow()).toEqual({ label: "Leagues 5/15", value: "01:30", hint: undefined });
            setSetting("autoLeagues", "false");
            expect(readRow()).toBeUndefined();
        });

        it("names thresholds and missing booster", () => {
            setSetting("autoLeaguesThreshold", "2");
            setSetting("autoLeaguesRunThreshold", "8");
            setSetting("autoLeaguesBoostedOnly", "true");
            expect(loadPage().readRow()).toEqual({
                label: "Leagues 5/15 (2<5<=8) no booster",
                value: "Wait run threshold",
                hint: "no booster",
            });
        });
    });
});
