import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { loadEventScript } from "../../testHelpers/EventScript";
import { MockHelper } from "../../testHelpers/MockHelpers";

// Boss Bang through its callers: the event parser, the event's "worth a visit"
// answer, the two blocks of the pipeline and the status panel.
//
// The game's side is played by click handlers on constructed pages. The markup
// follows the pages as the game serves them: an empty slot links to the team
// page, a built one shows its first girl, a tired one a marker as well.

const PREFIX = "HHAuto_";
const EVENT_ID = "boss_bang_event_7";
const ENABLED = PREFIX + "Setting_bossBangEvent";
const FIRST_TEAM = PREFIX + "Setting_bossBangMinTeam";
const TEAM_BUILD = PREFIX + "Temp_bossBangTeamBuild";
const EVENTS = PREFIX + "Temp_eventsList";
const AUTO_LOOP = PREFIX + "Temp_autoLoop";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const MINUTE_MS = 60_000;

type Slot = "empty" | "ready" | "tired";
const READY: Slot[] = ["ready", "ready", "ready", "ready", "ready"];
const TIRED: Slot[] = ["tired", "tired", "tired", "tired", "tired"];

/** What the script clicked, in order. */
let clicks: string[] = [];
let shownPage = "";

function showPage(page: string, body: string) {
    shownPage = page;
    MockHelper.mockPage(page, body);
}

interface EventTabOptions {
    slots?: Slot[];
    /** Chests waiting to be claimed. */
    chests?: number;
    isRewardShown?: boolean;
    isPotionGoalReached?: boolean;
    isBelowRequirements?: boolean;
    countdown?: string | null;
    /** The Bang button keeps its team when a slot is clicked. */
    isBangButtonStuck?: boolean;
    isBangButtonDisabled?: boolean;
}

function showEventTab({
    slots = [], chests = 0, isRewardShown = false, isPotionGoalReached = false, isBelowRequirements = false,
    countdown = "2h 30m", isBangButtonStuck = false, isBangButtonDisabled = false,
}: EventTabOptions = {}) {
    const slotRows = slots.map((slot, index) => slot === "empty"
        ? `<div class="boss-bang-team-slot" data-slot-index="${index + 1}"><a href="/add-boss-bang-team.html"></a></div>`
        : `<div class="boss-bang-team-slot" data-slot-index="${index}"><img class="boss-bang-team-first-girl">
            ${slot === "tired" ? `<div class="boss-bang-team-tired-girl"></div>` : ""}</div>`).join("");
    const chestButtons = Array.from({ length: chests }, (_, index) =>
        `<button rel="claim" class="progress-bar-claim-reward" tier="${index + 1}"></button>`).join("");
    const timer = countdown === null ? "" : `<div class="timer"><span rel="expires">${countdown}</span></div>`;
    const bangButton = slots.length === 0 ? "" : `<a id="start-bang-button" ${isBangButtonDisabled ? `disabled="disabled"` : ""}
        href="/boss-bang-battle.html?number_of_battles=1&amp;bb_team_index=9"></a>`;
    showPage("event", `<div id="contains_all"><div id="events">
        <div class="events-list"><a class="event-title active" href="/event.html?tab=${EVENT_ID}">Event Name</a></div>
        <div class="nc-panel">${timer}</div>
        <div id="boss_bang">${chestButtons}${bangButton}${slotRows}
            ${isBelowRequirements ? `<div class="boss-bang-requirements-row"></div>` : ""}
            ${isPotionGoalReached ? `<div class="boss-bang-event-info completed-event"></div>` : ""}</div>
    </div></div>${isRewardShown ? `<div id="rewards_popup"><a class="blue_button_L"></a></div>` : ""}`);

    $(".boss-bang-team-slot").on("click", function () {
        const index = this.getAttribute("data-slot-index");
        clicks.push(`slot ${index}`);
        if (!isBangButtonStuck) $("#start-bang-button").attr("href", `/boss-bang-battle.html?number_of_battles=1&bb_team_index=${index}`);
    });
    $(".progress-bar-claim-reward").on("click", function () { clicks.push(`chest ${this.getAttribute("tier")}`); });
    $("#rewards_popup .blue_button_L").on("click", () => { clicks.push("ok"); });
}

interface TeamPageOptions {
    girls?: number;
    hasAutoFill?: boolean;
    canValidate?: boolean;
    isConfirmShown?: boolean;
}

function showTeamPage({ girls = 7, hasAutoFill = true, canValidate = true, isConfirmShown = false }: TeamPageOptions = {}) {
    showPage("add-boss-bang-team", `
        <div class="team-hexagon">${`<div class="team-member-container" data-girl-id="1"></div>`.repeat(girls)}<div class="team-member-container"></div></div>
        <button id="auto-fill-team" ${hasAutoFill ? "" : "disabled"}></button>
        <button id="validate-team" ${canValidate ? "" : "disabled"}></button>
        ${isConfirmShown ? `<button id="confirm-boss-bang-team-creation"></button>` : ""}`);
    $("#auto-fill-team").on("click", () => { clicks.push("fill"); });
    $("#validate-team").on("click", () => { clicks.push("validate"); });
    $("#confirm-boss-bang-team-creation").on("click", () => { clicks.push("confirm"); });
}

function showBattlePage({ hasSkip = false, hasResult = false } = {}) {
    showPage("boss-bang-battle", `
        <div id="battle">${hasSkip ? `<button id="new-battle-skip-btn"></button>` : ""}</div>
        ${hasResult ? `<div id="rewards_popup"><button class="blue_button_L"></button></div>` : ""}`);
    $("#new-battle-skip-btn").on("click", () => { clicks.push("skip"); });
    $("#rewards_popup .blue_button_L").on("click", () => { clicks.push("ok"); });
}

const showHome = () => showPage("home", `<div id="contains_all"><div id="homepage"></div></div>`);

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: shownPage,
        ...changes,
    };
}

// One navigation per page load, so each test loads the script anew.
function loadScript() {
    jest.resetModules();
    require("../../../src/config/HHStoredVars");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const ajaxTracker = require("../../../src/game/ajaxTracker") as typeof import("../../../src/game/ajaxTracker");
    const { rememberDueEvents } = require("../../../src/mechanics/dueEvents") as typeof import("../../../src/mechanics/dueEvents");
    const events = loadEventScript();
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { updateData } = require("../../../src/Service/InfoService") as typeof import("../../../src/Service/InfoService");
    const findBlock = (id: string) => pipeline.find(({ name }) => name === id)!;
    const parseBlock = findBlock("handleBossBangParse");
    const fightBlock = findBlock("handleBossBangFight");
    const runBlock = async (block: typeof fightBlock, changes?: Partial<AutoLoopContext>) => {
        const context = makeContext(changes);
        const result = block.steps[0].fn(context);
        // The wait for the answer and the pause after it take 2250 ms.
        await jest.advanceTimersByTimeAsync(3000);
        const { ok } = await result;
        return { ok, isBusy: context.busy, action: context.lastActionPerformed };
    };
    return {
        timers,
        ajaxTracker,
        /** What the scan of the home page has found. */
        findOnHome: (eventId: string) => rememberDueEvents({ eventIDs: [], bossBangEventIDs: [eventId] }),
        parse: () => events.visitEvent(),
        isVisitWanted: () => events.isEventVisitWanted(EVENT_ID),
        clearEventData: () => events.clearEventData("event_1"),
        isParseReady: (changes?: Partial<AutoLoopContext>) => parseBlock.precondition(makeContext(changes)),
        runParse: (changes?: Partial<AutoLoopContext>) => runBlock(parseBlock, changes),
        isReady: (changes?: Partial<AutoLoopContext>) => fightBlock.precondition(makeContext(changes)),
        run: (changes?: Partial<AutoLoopContext>) => runBlock(fightBlock, changes),
        /** The rows of the status panel about this event, as text. */
        renderRows: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            updateData();
            return $("#pInfo li").toArray().map(row => $(row).text()).filter(text => text.startsWith("Boss Bang"));
        },
    };
}

describe("Boss Bang", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    const storedEntry = (id = EVENT_ID) => JSON.parse(sessionStorage.getItem(EVENTS) ?? "{}")[id];
    const register = (changes: object = {}) => sessionStorage.setItem(EVENTS, JSON.stringify({
        [EVENT_ID]: {
            id: EVENT_ID, type: "bossBang", seconds_before_end: NOW + 86400000, next_refresh: NOW + 3600000,
            isCompleted: false, ...changes,
        },
    }));
    const switchOff = () => localStorage.setItem(ENABLED, "false");

    /** The event tab or the path the script left for; null while it stays. */
    const readNavigation = () => {
        const target = sessionStorage.getItem(PREFIX + "Temp_lastNavTarget");
        if (target === null) return null;
        const { page, tab } = JSON.parse(target);
        return tab ?? page;
    };
    /** The whole address of a link the script follows; only the log has it. */
    const readFollowedLink = () => /safeNavigateHref: (\S+) in/.exec(Object.values({ ...sessionStorage }).join("\n"))?.[1];

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        // jsdom cannot navigate and says so.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem(AUTO_LOOP, "true");
        localStorage.setItem(ENABLED, "true");
        clicks = [];
        MockHelper.mockDomain("www.hentaiheroes.com", "event.html", `tab=${EVENT_ID}`);
        MockHelper.mockHeroLevel(500);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("the entry in the event list", () => {
        it("ends with the countdown of the page", async () => {
            showEventTab({ slots: READY, countdown: "2h 30m" });
            const { parse, timers } = loadScript();

            await parse();

            // 2 * 3600 + 30 * 60
            expect(timers.getSecondsLeft("eventBossBangGoing")).toBe(9000);
            // randomInterval(3600, 4000) = floor(0.5 * 401 + 3600) = 3800
            expect(storedEntry()).toEqual({
                id: EVENT_ID,
                type: "bossBang",
                seconds_before_end: NOW + 9000000,
                next_refresh: NOW + 3800000,
                isCompleted: false,
            });
        });

        it("lasts until the next visit when the page has no countdown", async () => {
            showEventTab({ slots: READY, countdown: null });
            const { parse, timers } = loadScript();

            await parse();

            expect(timers.getSecondsLeft("eventBossBangGoing")).toBe(3800);
        });

        it.each<{ name: string; tab: EventTabOptions; isCompleted: boolean }>([
            { name: "a team can fight", tab: { slots: ["tired", "tired", "ready", "tired", "tired"] }, isCompleted: false },
            { name: "a team is missing", tab: { slots: ["tired", "tired", "tired", "tired", "empty"] }, isCompleted: false },
            { name: "a chest waits", tab: { slots: TIRED, chests: 1 }, isCompleted: false },
            { name: "every team is tired", tab: { slots: TIRED }, isCompleted: true },
            { name: "all potions are in", tab: { isPotionGoalReached: true }, isCompleted: true },
            { name: "the account is below the requirements", tab: { isBelowRequirements: true }, isCompleted: true },
        ])("is completed when $name: $isCompleted", async ({ tab, isCompleted }) => {
            showEventTab(tab);

            await loadScript().parse();

            expect(storedEntry().isCompleted).toBe(isCompleted);
        });

        it("does not touch the page: that is the block's part", async () => {
            showEventTab({ slots: READY, chests: 1 });

            await loadScript().parse();
            await jest.advanceTimersByTimeAsync(5000);

            expect(clicks).toEqual([]);
            expect(readNavigation()).toBeNull();
        });
    });

    describe("a visit", () => {
        it.each([true, false])("is wanted with the switch: %s", (isOn) => {
            localStorage.setItem(ENABLED, String(isOn));
            register();
            const { isVisitWanted, clearEventData } = loadScript();

            expect(isVisitWanted()).toBe(isOn);
            clearEventData();
            expect(storedEntry() !== undefined).toBe(isOn);
        });
    });

    describe("the block that reads the event", () => {
        it("is ready for an event the home page shows", () => {
            showHome();
            const { isParseReady, findOnHome } = loadScript();
            expect(isParseReady()).toBe(false);
            findOnHome(EVENT_ID);
            expect(isParseReady()).toBe(true);
        });

        it("is ready on an open tab the list does not know yet", () => {
            showEventTab({ slots: READY });
            const { isParseReady, findOnHome } = loadScript();
            expect(isParseReady()).toBe(true);
            register();
            findOnHome(EVENT_ID);
            expect(isParseReady()).toBe(false);
        });

        it("is not ready on the tab of another event", () => {
            showPage("event", `<div id="contains_all"><div id="events"><div class="events-list">
                <a class="event-title active" href="/event.html?tab=event_3">Event Name</a></div></div></div>`);
            expect(loadScript().isParseReady()).toBe(false);
        });

        it("is not ready while switched off or after another action", () => {
            showHome();
            const { isParseReady, findOnHome } = loadScript();
            findOnHome(EVENT_ID);
            expect(isParseReady({ busy: true })).toBe(false);
            expect(isParseReady({ lastActionPerformed: "league" })).toBe(false);
            expect(isParseReady({ lastActionPerformed: "event" })).toBe(true);
            switchOff();
            expect(isParseReady()).toBe(false);
        });

        it("opens the tab of the event", async () => {
            showHome();
            const { runParse, findOnHome } = loadScript();
            findOnHome(EVENT_ID);

            expect(await runParse()).toEqual({ ok: true, isBusy: true, action: "event" });

            expect(readNavigation()).toBe(EVENT_ID);
        });
    });

    describe("the block that plays the event", () => {
        it("goes from any page to an event that is known", async () => {
            showHome();
            register();
            const { isReady, run } = loadScript();

            expect(isReady()).toBe(true);
            expect(await run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(readNavigation()).toBe(EVENT_ID);
        });

        it("goes to the event the home page shows before one from the list", async () => {
            showHome();
            register();
            const { isReady, run, findOnHome } = loadScript();
            findOnHome("boss_bang_event_8");

            expect(isReady()).toBe(true);
            await run();

            expect(readNavigation()).toBe("boss_bang_event_8");
        });

        it("is ready for an event only the home page knows", () => {
            showHome();
            const { isReady, findOnHome } = loadScript();
            findOnHome(EVENT_ID);
            expect(isReady()).toBe(true);
        });

        it.each([
            { name: "no event is known", prepare: () => sessionStorage.removeItem(EVENTS) },
            { name: "the event is completed", prepare: () => register({ isCompleted: true }) },
            { name: "the event has ended", prepare: () => register({ seconds_before_end: NOW - 1000 }) },
            { name: "the switch is off", prepare: switchOff },
            { name: "the loop is off", prepare: () => sessionStorage.setItem(AUTO_LOOP, "false") },
        ])("is not ready when $name", ({ prepare }) => {
            showHome();
            register();
            prepare();
            expect(loadScript().isReady()).toBe(false);
        });

        it("leaves the tick to a block that has acted", () => {
            showHome();
            register();
            const { isReady } = loadScript();
            expect(isReady({ busy: true })).toBe(false);
            expect(isReady({ lastActionPerformed: "league" })).toBe(false);
            expect(isReady({ lastActionPerformed: "bossBang" })).toBe(true);
        });

        it("waits out its pause, except on the pages of a fight and for a chest", () => {
            register();
            const { isReady, timers } = loadScript();
            timers.setTimer("nextBossBangTime", 60);

            showHome();
            expect(isReady()).toBe(false);
            showEventTab({ slots: READY });
            expect(isReady()).toBe(false);
            showEventTab({ slots: READY, chests: 1 });
            expect(isReady()).toBe(true);
            showEventTab({ slots: READY, isRewardShown: true });
            expect(isReady()).toBe(true);
            showBattlePage();
            expect(isReady()).toBe(true);
        });

        it("pauses when the event is gone by the time it runs", async () => {
            showHome();
            const { run, timers } = loadScript();

            expect(await run()).toEqual({ ok: true, isBusy: false, action: "bossBang" });

            // randomInterval(30, 60) = floor(0.5 * 31 + 30) = 45 minutes, less the 3 s of the run
            expect(timers.getSecondsLeft("nextBossBangTime")).toBe(2697);
            expect(readNavigation()).toBeNull();
        });
    });

    describe("a fight", () => {
        it.each<{ firstTeam: string; slots: Slot[]; slot: number }>([
            { firstTeam: "5", slots: READY, slot: 4 },
            { firstTeam: "1", slots: READY, slot: 0 },
            { firstTeam: "3", slots: READY, slot: 2 },
            { firstTeam: "5", slots: ["ready", "ready", "ready", "ready", "tired"], slot: 3 },
            // downwards from 2, then on from the last team
            { firstTeam: "2", slots: ["tired", "tired", "ready", "ready", "tired"], slot: 3 },
            // an empty field counts as the last team
            { firstTeam: "", slots: READY, slot: 4 },
        ])("starting with team $firstTeam and $slots takes slot $slot", async ({ firstTeam, slots, slot }) => {
            localStorage.setItem(FIRST_TEAM, firstTeam);
            register();
            showEventTab({ slots });
            const { isReady, run } = loadScript();

            expect(isReady()).toBe(true);
            expect(await run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(clicks).toEqual([`slot ${slot}`]);
            expect(readNavigation()).toBe("/boss-bang-battle.html");
            expect(readFollowedLink()).toBe(`/boss-bang-battle.html?number_of_battles=1&bb_team_index=${slot}`);
        });

        it.each([
            { name: "keeps another team", tab: { isBangButtonStuck: true } },
            { name: "is disabled", tab: { isBangButtonDisabled: true } },
        ])("is put off when the Bang button $name", async ({ tab }) => {
            register();
            showEventTab({ slots: READY, ...tab });
            const { run, timers } = loadScript();

            expect(await run()).toEqual({ ok: true, isBusy: false, action: "bossBang" });

            // randomInterval(10, 20) = floor(0.5 * 11 + 10) = 15 minutes, less the 3 s of the run
            expect(timers.getSecondsLeft("nextBossBangTime")).toBe(897);
            expect(readNavigation()).toBeNull();
        });

        it("is skipped on the battle page", async () => {
            showBattlePage({ hasSkip: true });
            const { isReady, run } = loadScript();

            expect(isReady()).toBe(true);
            expect(await run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(clicks).toEqual(["skip"]);
        });

        it("ends with OK on the result", async () => {
            showBattlePage({ hasSkip: true, hasResult: true });

            expect(await loadScript().run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(clicks).toEqual(["ok"]);
        });

        it("keeps the battle page for half a minute, then goes back to the event", async () => {
            register();
            showBattlePage();
            const { run } = loadScript();

            expect((await run()).isBusy).toBe(true);
            expect(readNavigation()).toBeNull();

            await jest.advanceTimersByTimeAsync(30_000);
            expect((await run()).isBusy).toBe(true);
            expect(readNavigation()).toBe(EVENT_ID);
        });
    });

    describe("a chest", () => {
        it("is claimed before the next team is built, one at a time", async () => {
            register();
            showEventTab({ slots: ["ready", "empty", "empty", "empty", "empty"], chests: 2 });

            expect(await loadScript().run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(clicks).toEqual(["chest 1"]);
        });

        it("waits for the popup of the one before", async () => {
            register();
            showEventTab({ slots: READY, chests: 1, isRewardShown: true });

            expect(await loadScript().run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(clicks).toEqual(["ok"]);
        });

        // The chests are lost with the event.
        it("is claimed with the switch off as well", async () => {
            switchOff();
            showEventTab({ slots: READY, chests: 1 });
            const { isReady, run } = loadScript();

            expect(isReady()).toBe(true);
            await run();

            expect(clicks).toEqual(["chest 1"]);
        });
    });

    describe("with the switch off", () => {
        it.each<{ name: string; slots: Slot[] }>([
            { name: "fights", slots: READY },
            { name: "builds", slots: ["ready", "empty", "empty", "empty", "empty"] },
        ])("a run that goes on neither $name nor leaves", async ({ slots }) => {
            switchOff();
            register();
            showEventTab({ slots });
            const { isReady, run } = loadScript();

            expect(isReady()).toBe(false);
            expect(await run()).toEqual({ ok: true, isBusy: false, action: "bossBang" });

            expect(clicks).toEqual([]);
            expect(readNavigation()).toBeNull();
        });
    });

    describe("a finished event", () => {
        it.each<{ name: string; tab: EventTabOptions }>([
            { name: "every team is tired", tab: { slots: TIRED } },
            { name: "all potions are in", tab: { isPotionGoalReached: true } },
            { name: "the account is below the requirements", tab: { isBelowRequirements: true } },
        ])("is noted once and then left alone: $name", async ({ tab }) => {
            register();
            showEventTab(tab);
            const { isReady, run } = loadScript();

            expect(isReady()).toBe(true);
            expect(await run()).toEqual({ ok: true, isBusy: false, action: "bossBang" });

            expect(storedEntry()).toEqual({
                id: EVENT_ID, type: "bossBang", seconds_before_end: NOW + 86400000, next_refresh: NOW + 3600000, isCompleted: true,
            });
            expect(isReady()).toBe(false);
            expect(clicks).toEqual([]);
        });

        it("gets an entry when it has none", async () => {
            showEventTab({ slots: TIRED });

            await loadScript().run();

            expect(storedEntry()).toEqual({ id: EVENT_ID, type: "bossBang", isCompleted: true });
        });
    });

    describe("a team", () => {
        it("is built on a page the script opens and remembers", async () => {
            register();
            showEventTab({ slots: ["ready", "empty", "empty", "empty", "empty"] });
            const { isReady, run } = loadScript();

            expect(isReady()).toBe(true);
            expect(await run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(readNavigation()).toBe("/add-boss-bang-team.html");
            expect(sessionStorage.getItem(TEAM_BUILD)).toBe(String(NOW));
        });

        // A player who builds a team by hand must not have it validated.
        it.each([
            { name: "the player opened", openedAt: null, isReady: false },
            { name: "the script opened just now", openedAt: NOW - 1000, isReady: true },
            { name: "the script opened ten minutes ago", openedAt: NOW - 10 * MINUTE_MS, isReady: false },
        ])("on a page $name is worked on: $isReady", ({ openedAt, isReady }) => {
            if (openedAt !== null) sessionStorage.setItem(TEAM_BUILD, String(openedAt));
            showTeamPage();
            expect(loadScript().isReady()).toBe(isReady);
        });

        it.each<{ name: string; page: TeamPageOptions; expected: string[] }>([
            { name: "fills an empty team", page: { girls: 0 }, expected: ["fill"] },
            { name: "validates a full team", page: {}, expected: ["validate"] },
            { name: "confirms the team", page: { isConfirmShown: true }, expected: ["confirm"] },
            { name: "waits for the question after the validation", page: { canValidate: false }, expected: [] },
        ])("$name", async ({ page, expected }) => {
            sessionStorage.setItem(TEAM_BUILD, String(NOW));
            showTeamPage(page);

            expect(await loadScript().run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(clicks).toEqual(expected);
            expect(sessionStorage.getItem(TEAM_BUILD)).toBe(page.isConfirmShown ? null : String(NOW));
            expect(readNavigation()).toBeNull();
        });

        it.each<TeamPageOptions>([
            { girls: 6 },
            { girls: 0, hasAutoFill: false },
        ])("is given up for a while when girls are missing: %j", async (page) => {
            register();
            showTeamPage(page);
            const { run, timers } = loadScript();

            expect(await run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

            expect(clicks).toEqual([]);
            // 45 minutes less the 3 s of the run
            expect(timers.getSecondsLeft("nextBossBangTime")).toBe(2697);
            expect(readNavigation()).toBe(EVENT_ID);
        });
    });

    it.each([
        { name: "a chest", prepare: () => showEventTab({ slots: READY, chests: 1 }) },
        { name: "the confirmation of a team", prepare: () => showTeamPage({ isConfirmShown: true }) },
        { name: "the end of a fight", prepare: () => showBattlePage({ hasResult: true }) },
    ])("puts off $name while another request runs, and holds the page", async ({ prepare }) => {
        register();
        sessionStorage.setItem(TEAM_BUILD, String(NOW));
        prepare();
        const { run, ajaxTracker } = loadScript();
        ajaxTracker.acquirePostMutex("test");

        expect(await run()).toEqual({ ok: true, isBusy: true, action: "bossBang" });

        expect(clicks).toEqual([]);
        expect(sessionStorage.getItem(TEAM_BUILD)).toBe(String(NOW));
    });

    it.each([
        { name: "a chest", prepare: () => showEventTab({ slots: READY, chests: 1 }) },
        { name: "the confirmation of a team", prepare: () => showTeamPage({ isConfirmShown: true }) },
        { name: "the end of a fight", prepare: () => showBattlePage({ hasResult: true }) },
    ])("lets other requests through again after $name", async ({ prepare }) => {
        register();
        prepare();
        const { run, ajaxTracker } = loadScript();

        await run();

        expect(clicks).toHaveLength(1);
        expect(ajaxTracker.isPostInFlight()).toBe(false);
    });

    describe("the status panel", () => {
        beforeEach(() => {
            localStorage.setItem(PREFIX + "Setting_showInfo", "true");
            showHome();
            register();
        });

        it("shows the pause while the event runs", () => {
            const { renderRows, timers } = loadScript();
            expect(renderRows()).toEqual([]);

            timers.setTimer("nextBossBangTime", 600);

            expect(renderRows()).toHaveLength(1);
        });

        it.each([
            { name: "the event is completed", prepare: () => register({ isCompleted: true }) },
            { name: "the event has ended", prepare: () => register({ seconds_before_end: NOW - 1000 }) },
            { name: "no event is known", prepare: () => sessionStorage.removeItem(EVENTS) },
            { name: "the switch is off", prepare: switchOff },
        ])("shows nothing when $name", ({ prepare }) => {
            const { renderRows, timers } = loadScript();
            timers.setTimer("nextBossBangTime", 600);
            prepare();
            expect(renderRows()).toEqual([]);
        });
    });
});
