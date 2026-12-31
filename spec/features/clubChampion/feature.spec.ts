import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The club champion through its callers: the block of the pipeline, the page
// handler and the status panel. Building the team is in
// spec/mechanics/championTeam.spec.ts, the timers shared with the champions and
// the wait without a ticket are in spec/mechanics/championTimers.spec.ts.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const PLAYER = 1;
const MINUTE = 60;
const HOUR = 3600;

const makeContext = (changes: Partial<AutoLoopContext> = {}) => ({
    busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true, currentPage: "home", ...changes,
}) as AutoLoopContext;

// The page navigation can be scheduled once per page load, so each test loads the script anew.
function loadPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const { disableFeatureFlag } = require("../../../src/game/ConfigHelper") as typeof import("../../../src/game/ConfigHelper");
    const { acquirePostMutex, installAjaxTracker } = require("../../../src/game/ajaxTracker") as typeof import("../../../src/game/ajaxTracker");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handleClubChampion")!;
    return {
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)) === true,
        /** Runs the block and lets everything it has scheduled happen. */
        run: async () => {
            const context = makeContext();
            const running = block.steps[0].fn(context);
            await jest.advanceTimersByTimeAsync(60000);
            const result = await running;
            return { isOk: result.ok, isBusy: context.busy, action: context.lastActionPerformed };
        },
        handlePage: () => handlePageSpecific(makeContext({ currentPage: "club_champion" })),
        readRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").filter((_i, row) => $(row).text().startsWith("Club champion")).text();
        },
        /** The seconds from the start of the test to the next look; null without a timer. */
        readWait: () => {
            const timer = timers.getTimer("nextClubChampionTime");
            return timer === -1 ? null : (timer - NOW) / 1000;
        },
        setWait: (seconds: number) => timers.setTimer("nextClubChampionTime", seconds),
        /** What features/club does for a player without a club. */
        leaveClub: () => disableFeatureFlag("isEnabledClubChamp"),
        acquirePostMutex,
        installAjaxTracker,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
/** Where the script went; null while it stays. */
const readTarget = () => JSON.parse(readTemp("lastNavTarget") ?? "{}").page ?? null;

/** jsdom has no innerText of its own. */
const setInnerText = (selector: string, text: string) =>
    Object.defineProperty(document.querySelector(selector), "innerText", { value: text, configurable: true });

interface ClubPage {
    /** The tickets of the player in the list of the challenges; undefined when the player is not in it. */
    ticketsUsed?: string;
    teamRest?: string;
    championRest?: string;
    hasGirlReward?: boolean;
}

const renderRests = ({ teamRest, championRest, hasGirlReward }: ClubPage) => `
    <div class="club_champions_details_container">
        ${teamRest ? `<div class="team_rest_timer"><span rel="timer"> ${teamRest} </span></div>` : ""}
        ${championRest ? `<div class="champion_rest_timer"><span rel="expires">${championRest}</span></div>` : ""}
    </div>
    <div id="club_champions"><div class="club_champions_rewards_container">
        <div class="slot ${hasGirlReward ? "slot_girl_shards" : ""}"></div></div></div>`;

/** The club page on its champions tab. */
function showClubPage(content: ClubPage = {}) {
    const { ticketsUsed } = content;
    MockHelper.mockDomain("www.hentaiheroes.com", "clubs.html");
    MockHelper.mockPage("clubs", `
        <div id="club_champions_tab"></div>
        <div class="club-champion-members-challenges">
            ${ticketsUsed === undefined ? "" : `<div class="player-row"><div class="data-column"></div>
                <div class="data-column"></div><div class="data-column tickets-used"></div></div>`}
        </div>
        ${renderRests(content)}`);
    if (ticketsUsed !== undefined) setInnerText(".tickets-used", ticketsUsed);
    // jsdom lays nothing out; without a box the tab counts as hidden.
    document.querySelector(".club-champion-members-challenges")!.getClientRects = () => [{}] as unknown as DOMRectList;
}

interface BattlePage {
    tickets?: number;
    hasFightButton?: boolean;
    /** The countdown while the girls rest. */
    rest?: string;
    fight?: { active: boolean; participants?: { id_member: number | string; challenge_count: number }[] };
}

/** The battle page. Returns the clicks on the fight button. */
function showBattlePage({ tickets = 2, hasFightButton = true, rest, fight = { active: false, participants: [] } }: BattlePage = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "club-champion.html");
    unsafeWindow.championData = { champion: { id: 3, poses: [] }, team: [], freeDrafts: 5, fight };
    MockHelper.mockPage("club_champion", `
        <div class="champions-top__inner-wrapper"></div>
        <div class="input-field"><span></span><span class="tickets"></span></div>
        ${rest === undefined ? "" : `<div class="champions-bottom__rest"><div class="timer"><span rel="expires">${rest}</span></div></div>`}
        ${hasFightButton ? `<button rel="perform" class="blue_button_L"></button>` : ""}`);
    setInnerText(".tickets", `x / ${tickets}`);
    const onFight = jest.fn();
    $("button[rel=perform]").on("click", onFight);
    return onFight;
}

describe("club champion", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        setSetting("autoClubChamp", "true");
        setSetting("autoClubChampMax", "999");
        setSetting("showInfo", "true");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(500);
        MockHelper.mockEnergiesQuest(50, 100);
        Object.assign(unsafeWindow.shared!.Hero!.infos, { id: PLAYER });
    });

    afterEach(() => {
        $(document).off();
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        unsafeWindow.championData = undefined;
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("the block is ready", () => {
        it("while the switch is on and no timer runs", () => {
            const { isReady, setWait } = loadPage();
            expect(isReady()).toBe(true);
            setWait(60);
            expect(isReady()).toBe(false);
        });

        it("not while the switch is off", () => {
            setSetting("autoClubChamp", "false");
            expect(loadPage().isReady()).toBe(false);
        });

        it("not without a club", () => {
            const { isReady, leaveClub } = loadPage();
            leaveClub();
            expect(isReady()).toBe(false);
        });

        it("also while the script waits for a contest", () => {
            expect(loadPage().isReady({ canCollectCompetitionActive: false })).toBe(true);
        });
    });

    it("goes to the club page first", async () => {
        expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, action: "clubChampion" });
        expect(readTarget()).toBe("/clubs.html");
    });

    describe("on the club page", () => {
        it("goes to a champion the player has fought already", async () => {
            showClubPage({ ticketsUsed: "3" });
            const { run, readWait } = loadPage();
            expect((await run()).isBusy).toBe(true);
            expect(readTarget()).toBe("/club-champion.html");
            expect(readWait()).toBeNull();
        });

        it("goes home when the player has not, and looks again in 15 minutes", async () => {
            showClubPage();
            const { run, readWait } = loadPage();
            expect((await run()).isBusy).toBe(false);
            expect(readTarget()).toBe("/home.html");
            expect(readWait()).toBe(15 * MINUTE);
        });

        it("goes to him all the same when the player wants to start him", async () => {
            setSetting("autoClubForceStart", "true");
            showClubPage();
            expect((await loadPage().run()).isBusy).toBe(true);
            expect(readTarget()).toBe("/club-champion.html");
        });

        it.each([
            { ticketsUsed: "9", target: "/club-champion.html" },
            { ticketsUsed: "10", target: "/home.html" },
            // Everything but the digits is dropped.
            { ticketsUsed: "1 0 x", target: "/home.html" },
        ])("with $ticketsUsed of 10 tickets used goes to $target", async ({ ticketsUsed, target }) => {
            setSetting("autoClubChampMax", "10");
            showClubPage({ ticketsUsed });
            await loadPage().run();
            expect(readTarget()).toBe(target);
        });

        it("waits for hours after the last ticket, whatever the champions do", async () => {
            setSetting("autoClubChampMax", "10");
            setSetting("autoChamps", "true");
            setSetting("autoChampAlignTimer", "true");
            showClubPage({ ticketsUsed: "10" });
            const { run, readWait } = loadPage();

            expect((await run()).isBusy).toBe(false);

            expect(readWait()).toBe(4 * HOUR);
            expect(readTemp("clubChampLimitReached")).toBe("true");
        });

        // The menu stores what is in the input at that moment.
        it("uses no ticket while the field for their number is empty", async () => {
            setSetting("autoClubChampMax", "");
            showClubPage({ ticketsUsed: "0" });
            await loadPage().run();
            expect(readTarget()).toBe("/home.html");
        });

        it("forgets the last ticket with the next look", async () => {
            setTemp("clubChampLimitReached", "true");
            showClubPage({ ticketsUsed: "3" });
            await loadPage().run();
            expect(readTemp("clubChampLimitReached")).toBeNull();
        });

        it.each<[string, ClubPage, number]>([
            ["the rest of the girls", { teamRest: "14m 37s" }, 14 * MINUTE + 37],
            ["the rest of the girls before that of the champion", { teamRest: "14m 37s", championRest: "5h 53m" }, 14 * MINUTE + 37],
            ["the rest of the champion", { championRest: "5h 53m" }, 5 * HOUR + 53 * MINUTE],
            ["half an hour when he gives a girl", { championRest: "5h 53m", hasGirlReward: true }, 30 * MINUTE],
        ])("waits for %s", async (_case, content, seconds) => {
            showClubPage({ ticketsUsed: "3", ...content });
            const { run, readWait } = loadPage();

            expect((await run()).isBusy).toBe(false);

            expect(readTarget()).toBe("/home.html");
            expect(readWait()).toBe(seconds);
        });

        it("waits for about two hours at most when the player wants to start him", async () => {
            setSetting("autoClubForceStart", "true");
            showClubPage({ championRest: "5h 53m" });
            const { run, readWait } = loadPage();
            await run();
            expect(readTarget()).toBe("/home.html");
            expect(readWait()).toBe(115 * MINUTE);
        });
    });

    describe("on another tab of the club page", () => {
        /** The members tab. The content of the champions tab is not there before the game has answered. */
        function showMembersTab(answerAfterMs: number) {
            MockHelper.mockDomain("www.hentaiheroes.com", "clubs.html");
            MockHelper.mockPage("clubs", `<div id="club_champions_tab"></div>`);
            // A class of its own per test, because the script hooks into its prototype.
            class FakeXhr {
                private onAnswer: () => void = () => undefined;
                open() { /* nothing to open */ }
                addEventListener(_event: string, listener: () => void) { this.onAnswer = listener; }
                send() {
                    setTimeout(() => {
                        $("body").append(renderRests({ championRest: "5h 53m" }));
                        this.onAnswer();
                    }, answerAfterMs);
                }
            }
            window.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
            const onTab = jest.fn(() => {
                const request = new window.XMLHttpRequest();
                request.open("POST", "/ajax.php");
                request.send();
            });
            $("#club_champions_tab").on("click", onTab);
            return onTab;
        }

        /** Loads the script so that it counts the requests of the page, as it does after its start. */
        function loadTrackedPage() {
            const page = loadPage();
            page.installAjaxTracker();
            return page;
        }

        const realXhr = window.XMLHttpRequest;
        afterEach(() => { window.XMLHttpRequest = realXhr; });

        it("opens the champions tab and reads it once it is loaded", async () => {
            const onTab = showMembersTab(3000);
            const { run, readWait } = loadTrackedPage();
            await run();
            expect(onTab).toHaveBeenCalledTimes(1);
            expect(readTarget()).toBe("/home.html");
            // The wait begins after the answer, so it ends later than the rest counted from the start.
            expect(readWait()).toBeGreaterThan(5 * HOUR + 53 * MINUTE);
            expect(readWait()).toBeLessThan(5 * HOUR + 54 * MINUTE);
        });

        it("goes on without the content when the answer takes longer than 15 seconds", async () => {
            showMembersTab(20000);
            const { run, readWait } = loadTrackedPage();
            expect((await run()).isBusy).toBe(false);
            expect(readTarget()).toBe("/home.html");
            expect(readWait()).toBeGreaterThan(15 * MINUTE);
            expect(readWait()).toBeLessThan(16 * MINUTE);
        });
    });

    describe("the battle page", () => {
        it("uses a ticket, waits a quarter of an hour and goes back to the club", async () => {
            const onFight = showBattlePage();
            const { run, readWait } = loadPage();
            expect((await run()).isBusy).toBe(true);
            expect(onFight).toHaveBeenCalledTimes(1);
            expect(readWait()).toBe(15 * MINUTE);
            expect(readTarget()).toBe("/clubs.html");
        });

        it("uses a ticket when the fight names no participants", async () => {
            const onFight = showBattlePage({ fight: { active: false } });
            const { run, readWait } = loadPage();
            expect((await run()).isBusy).toBe(true);
            expect(onFight).toHaveBeenCalledTimes(1);
            expect(readWait()).toBe(15 * MINUTE);
            expect(readTarget()).toBe("/clubs.html");
        });

        // Unlike the champions.
        it("does not wait for another request", async () => {
            const onFight = showBattlePage();
            const { acquirePostMutex, run } = loadPage();
            acquirePostMutex("another");
            await run();
            expect(onFight).toHaveBeenCalledTimes(1);
        });

        it.each([
            { name: "the player has fought", active: true, id_member: PLAYER, challenge_count: 1, isBuilt: false },
            { name: "the id is text", active: true, id_member: String(PLAYER), challenge_count: 1, isBuilt: false },
            { name: "the player has not fought", active: true, id_member: PLAYER, challenge_count: 0, isBuilt: true },
            { name: "only others have fought", active: true, id_member: 1000, challenge_count: 1, isBuilt: true },
            { name: "the fight is over", active: false, id_member: PLAYER, challenge_count: 1, isBuilt: true },
        ])("builds a team when $name: $isBuilt", async ({ active, id_member, challenge_count, isBuilt }) => {
            setSetting("autoBuildChampsTeam", "true");
            const onFight = showBattlePage({ fight: { active, participants: [{ id_member, challenge_count }] } });
            await loadPage().run();
            expect(readTemp("champBuildTeam")).toBe(isBuilt ? "club" : null);
            expect(onFight).toHaveBeenCalledTimes(isBuilt ? 0 : 1);
        });

        it.each([
            { name: "the girls rest", rest: "10m", seconds: 10 * MINUTE + 10 },
            { name: "the rest has no countdown", rest: "", seconds: 10 },
            { name: "nothing says why", rest: undefined, seconds: 15 * MINUTE },
        ])("goes home without a fight button when $name", async ({ rest, seconds }) => {
            showBattlePage({ hasFightButton: false, rest });
            const { run, readWait } = loadPage();
            expect((await run()).isBusy).toBe(true);
            expect(readTarget()).toBe("/home.html");
            expect(readWait()).toBe(seconds);
        });
    });

    describe("opening the battle page while the timer runs", () => {
        /** The wait after the page handler has run, from a wait before of so many seconds. */
        async function readWaitAfterOpening(seconds: number, content?: BattlePage) {
            showBattlePage(content);
            const { handlePage, setWait, readWait } = loadPage();
            setWait(seconds);
            await handlePage();
            return readWait();
        }

        it.each([
            { before: 600, after: 30 },
            { before: 61, after: 30 },
            { before: 60, after: 60 },
        ])("turns $before seconds into $after when he can be fought", async ({ before, after }) => {
            expect(await readWaitAfterOpening(before)).toBe(after);
        });

        it("changes nothing while he cannot be fought", async () => {
            expect(await readWaitAfterOpening(600, { hasFightButton: false })).toBe(600);
            expect(await readWaitAfterOpening(600, { rest: "10m" })).toBe(600);
        });

        it("changes nothing while the switch is off", async () => {
            setSetting("autoClubChamp", "false");
            expect(await readWaitAfterOpening(600)).toBe(600);
        });

        it("does it once per page load", async () => {
            showBattlePage();
            const { handlePage, setWait, readWait } = loadPage();
            await handlePage();
            setWait(600);
            await handlePage();
            expect(readWait()).toBe(600);
        });
    });

    describe("the row of the status panel", () => {
        it("shows the time until the next look", () => {
            const { readRow, setWait } = loadPage();
            setWait(65);
            expect(readRow()).toBe("Club champion01:05");
        });

        it("is not there while the switch is off", () => {
            setSetting("autoClubChamp", "false");
            expect(loadPage().readRow()).toBe("");
        });

        it("is not there without a club", () => {
            const { readRow, leaveClub } = loadPage();
            leaveClub();
            expect(readRow()).toBe("");
        });
    });
});
