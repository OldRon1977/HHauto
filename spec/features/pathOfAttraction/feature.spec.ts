import { loadEventScript } from "../../testHelpers/EventScript";
import { storeHaremSize } from "../../testHelpers/HaremSize";
import { MockHelper } from "../../testHelpers/MockHelpers";
import { pageGlobals } from "../../testHelpers/PageGlobals";
import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";

// Path of Attraction through its callers: the event parser, the event's "worth
// a visit" answer and the page handlers of the event page and of the event's
// former page of its own.
//
// Unlike the other events with rewards, the entry does not start collecting:
// the parser runs behind the plusEvent switches, the page handler always. The
// page handler must collect whatever the display settings say (#1816).
//
// A claim ends with the close of the reward popup, which reloads the page, so
// one page load yields one claim.

const PREFIX = "HHAuto_";
const EVENT_ID = "path_event_110";
const COLLECT = PREFIX + "Setting_autoPoACollect";
const COLLECT_ALL = PREFIX + "Setting_autoPoACollectAll";
const COLLECT_LIST = PREFIX + "Setting_autoPoACollectablesList";
const COLLECT_ALL_HOURS = PREFIX + "Setting_collectAllTimer";
const SHOW_RECAP = PREFIX + "Setting_showRewardsRecap";
const SHOW_CLUB = PREFIX + "Setting_showClubButtonInPoa";
const HIDE_CLAIMED = PREFIX + "Setting_AllMaskRewards";
const MANUAL = PREFIX + "Temp_poaManualCollectAll";
const END_DATE = PREFIX + "Temp_PoAEndDate";
const AUTO_LOOP = PREFIX + "Temp_autoLoop";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

type RewardState = "claimable" | "claimed" | "locked";

interface Reward {
    type: string;
    state: RewardState;
    amount?: number;
}

interface Tier {
    free: Reward;
    paid: Reward;
}

const reward = (type: string, state: RewardState = "claimable", amount = 1): Reward => ({ type, state, amount });

const TIERS: Tier[] = [
    { free: reward("gems", "claimed"), paid: reward("gems", "claimable", 5) },
    { free: reward("orbs", "claimable", 2), paid: reward("ticket", "claimable", 3) },
    { free: reward("ticket", "claimable", 4), paid: reward("orbs", "locked") },
];

const ALL_CLAIMED: Tier[] = [{ free: reward("gems", "claimed"), paid: reward("gems", "claimed") }];

interface PageOptions {
    tiers?: Tier[];
    /** The text of the countdown, null for a page without the element. */
    countdown?: string | null;
    hasPass?: boolean;
    hasRewardPopup?: boolean;
}

/** What the script clicked, in order: "free 2" for a slot, "claim" for the button. */
let clicks: string[] = [];
let popupClicks = 0;

function showPage({ tiers = TIERS, countdown = "2h 30m", hasPass = false, hasRewardPopup = false }: PageOptions = {}) {
    const timer = countdown === null ? ""
        : `<div class="event-timer"><p>Ends in <span rel="expires">${countdown}</span></p></div>`;
    const half = (name: string, css: string, tier: number, { type, state, amount }: Reward) =>
        `<div class="nc-poa-reward-container ${css} ${state}" data-nc-reward-id="${tier}" data-half="${name}">
            <div class="slot slot_${type}"><div class="amount">${amount}</div></div>
        </div>`;
    const pairs = tiers.map((tier, index) => `<div class="nc-poa-reward-pair">
            ${half("free", "nc-poa-free-reward", index + 1, tier.free)}
            <div class="nc-poa-step-indicator"></div>
            ${half("paid", "nc-poa-locked-reward", index + 1, tier.paid)}
        </div>`).join("");
    MockHelper.mockPage("event", `<div id="contains_all"><div id="events">
        <div class="events-list"><a class="event-title active" href="/event.html?tab=${EVENT_ID}">Event Name</a></div>
        <div class="nc-panel"><div class="nc-panel-header">${timer}</div><div class="nc-panel-body">
            <div id="poa-content">
                <div class="girls"></div>
                <div class="objective">
                    <div class="buttons"><button data-href="/champions-map.html"></button></div>
                    <div class="reward"><button class="purple_button_L">Claim</button></div>
                </div>
            </div>
            <div class="scroll-area poa"><div id="nc-poa-tape-rewards">${pairs}</div></div>
        </div></div>
    </div></div>
    ${hasRewardPopup ? `<div id="rewards_popup"><button class="blue_button_L">Ok</button></div>` : ""}`);
    pageGlobals.bonus_rewards_unlocked = hasPass;
    $(".nc-poa-reward-container .slot").on("click", function () {
        const container = this.parentElement!;
        clicks.push(`${container.dataset.half} ${container.dataset.ncRewardId}`);
    });
    $("#poa-content .objective .reward button").on("click", () => { clicks.push("claim"); });
    $("#rewards_popup button").on("click", () => { popupClicks++; });
}

// The page handler starts collecting once per page load, so each test loads
// the modules anew.
function loadScript() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const { isEventReadable, isEventVisitDue, isEventVisitWanted, visitEvent } = loadEventScript();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { stateRegistry } = require("../../../src/core/state/stateRegistry") as typeof import("../../../src/core/state/stateRegistry");
    timers.setTimers({});
    return {
        timers,
        /** What the menu does after the player has switched the setting on. */
        switchedOn: (key: string) => stateRegistry[key].events!.change.call({ checked: true } as HTMLInputElement),
        parse: () => visitEvent(),
        isEventReadable,
        isEventVisitWanted,
        isEventVisitDue,
        handlePage: (page = "event") =>
            handlePageSpecific({ currentPage: page, lastActionPerformed: "none" } as unknown as AutoLoopContext),
    };
}

describe("Path of Attraction", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    const storedEntry = () => JSON.parse(sessionStorage.getItem(PREFIX + "Temp_eventsList") ?? "{}")[EVENT_ID];
    const autoLoop = () => sessionStorage.getItem(AUTO_LOOP);
    const switchOn = (...keys: string[]) => keys.forEach(key => localStorage.setItem(key, "true"));
    const collectList = (...types: string[]) => localStorage.setItem(COLLECT_LIST, JSON.stringify(types));
    const setAccount = (girls: number, world: number) => {
        storeHaremSize(girls);
        unsafeWindow.shared!.Hero!.infos.questing = { id_world: world };
    };

    // Long enough for the two pauses of a claim (550 + 550 ms), short of the
    // 15 s after which a missing popup restarts the loop.
    const run = () => jest.advanceTimersByTimeAsync(2000);

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // randomInterval(900, 1020) = floor(0.5 * 121 + 900) = 960
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
            return (this.closest(`[style*="display: none"]`) ? [] : [{}]) as unknown as DOMRectList;
        };
        localStorage.clear();
        sessionStorage.clear();
        // On by default.
        localStorage.setItem(SHOW_RECAP, "false");
        localStorage.setItem(SHOW_CLUB, "false");
        clicks = [];
        popupClicks = 0;
        MockHelper.mockDomain("www.hentaiheroes.com", "event.html", `tab=${EVENT_ID}`);
        MockHelper.mockHeroLevel(500);
        setAccount(10, 2);
        showPage();
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        document.body.innerHTML = "";
        delete pageGlobals.bonus_rewards_unlocked;
        restoreLocation();
    });

    describe("the entry in the event list", () => {
        it("takes the end of the event from the countdown", async () => {
            const { parse, timers } = loadScript();

            await parse();

            // 2 * 3600 + 30 * 60 = 9000; the refresh is maxCollectionDelay, 6 h
            expect(timers.getSecondsLeft("PoARemainingTime")).toBe(9000);
            expect(Number(localStorage.getItem(END_DATE))).toBe(NOW / 1000 + 9000);
            expect(storedEntry()).toEqual({
                id: EVENT_ID,
                type: "poa",
                seconds_before_end: NOW + 9000000,
                next_refresh: NOW + 21600000,
                isCompleted: false,
            });
        });

        it.each([
            // the window opens 1 h before the end, so the next look is due by then
            { countdown: "2h 30m", hours: "1", refresh: 3600 },
            // the window is longer than the usual 6 h
            { countdown: "2h 30m", hours: "12", refresh: 21600 },
            // 2 days are further away than both the window and 6 h
            { countdown: "2d 0h", hours: "1", refresh: 21600 },
        ])("with collect all $hours h before the end looks again after $refresh s at $countdown", async ({ countdown, hours, refresh }) => {
            showPage({ countdown });
            switchOn(COLLECT_ALL);
            localStorage.setItem(COLLECT_ALL_HOURS, hours);
            const { parse } = loadScript();

            await parse();

            expect(storedEntry().next_refresh).toBe(NOW + refresh * 1000);
        });

        // getSecondsLeft answers 0 for "no timer stored" too. An entry dated to
        // the moment it is written is dropped as expired on the next tick, the
        // id counts as unregistered again, and the same page is parsed every
        // two seconds (#1738, #1846).
        it("books an hour on a page without a countdown, and looks again inside it", async () => {
            showPage({ countdown: null });
            switchOn(COLLECT);
            const { parse, isEventVisitDue, timers } = loadScript();
            const { readStaleEventIds } = require("../../../src/mechanics/eventRegistry") as typeof import("../../../src/mechanics/eventRegistry");

            await parse();

            expect(timers.getTimer("PoARemainingTime")).toBe(-1);
            expect(localStorage.getItem(END_DATE)).toBeNull();
            // half of 3600
            expect(storedEntry().seconds_before_end).toBe(NOW + 3600000);
            expect(storedEntry().next_refresh).toBe(NOW + 1800000);

            // What handleEventParsing asks on every tick; it drops expired entries.
            readStaleEventIds(NOW + 1000);
            expect(storedEntry()).toBeDefined();
            expect(isEventVisitDue(EVENT_ID)).toBe(false);
        });

        it("counts 15 to 17 minutes for a countdown that cannot be read", async () => {
            showPage({ countdown: "" });
            const { parse, timers } = loadScript();

            await parse();

            expect(timers.getSecondsLeft("PoARemainingTime")).toBe(960);
            expect(storedEntry().seconds_before_end).toBe(NOW + 960000);
        });

        it.each([
            { stored: "a running timer and its end date", hasEndDate: true, seconds: 5000 },
            { stored: "a running timer without its end date", hasEndDate: false, seconds: 9000 },
        ])("with $stored counts $seconds s", async ({ hasEndDate, seconds }) => {
            if (hasEndDate) localStorage.setItem(END_DATE, String(NOW / 1000 + 5000));
            const { parse, timers } = loadScript();
            timers.setTimer("PoARemainingTime", 5000);

            await parse();

            expect(timers.getSecondsLeft("PoARemainingTime")).toBe(seconds);
            expect(storedEntry().seconds_before_end).toBe(NOW + seconds * 1000);
        });

        it("keeps a known end when the countdown is gone", async () => {
            showPage({ countdown: null });
            const { parse, timers } = loadScript();
            timers.setTimer("PoARemainingTime", 5000);

            await parse();

            expect(storedEntry().seconds_before_end).toBe(NOW + 5000000);
        });

        it.each([
            { what: "the free half claimed, no pass", free: "claimed", paid: "claimable", hasPass: false, isCompleted: true },
            { what: "the free half claimed, the pass half open", free: "claimed", paid: "claimable", hasPass: true, isCompleted: false },
            { what: "both halves claimed", free: "claimed", paid: "claimed", hasPass: true, isCompleted: true },
            { what: "the free half open", free: "claimable", paid: "claimed", hasPass: true, isCompleted: false },
            { what: "the free half locked", free: "locked", paid: "locked", hasPass: false, isCompleted: false },
        ])("is completed: $isCompleted with $what", async ({ free, paid, hasPass, isCompleted }) => {
            showPage({ tiers: [{ free: reward("gems", free as RewardState), paid: reward("gems", paid as RewardState) }], hasPass });
            const { parse } = loadScript();

            await parse();

            expect(storedEntry().isCompleted).toBe(isCompleted);
        });

        it("claims nothing", async () => {
            switchOn(COLLECT, COLLECT_ALL, MANUAL);
            collectList("orbs");
            const { parse } = loadScript();

            await parse();
            await run();

            expect(clicks).toEqual([]);
            expect(autoLoop()).toBeNull();
        });
    });

    describe("worth a visit", () => {
        it.each([
            { keys: [] as string[], isEnabled: false },
            { keys: [COLLECT], isEnabled: true },
            { keys: [COLLECT_ALL], isEnabled: true },
            { keys: [MANUAL], isEnabled: true },
        ])("is $isEnabled with the switches $keys", ({ keys, isEnabled }) => {
            switchOn(...keys);
            const { isEventReadable, isEventVisitWanted } = loadScript();

            // Read without a switch as well: the page's own buttons need it.
            expect(isEventReadable(EVENT_ID)).toBe(true);
            expect(isEventVisitWanted(EVENT_ID)).toBe(isEnabled);
        });

        // The game's own words on the locked page: "at least on the Second
        // World" and "at least 10 girls".
        it.each([
            { girls: 10, world: 2, isOpen: true },
            { girls: 9, world: 2, isOpen: false },
            { girls: 25, world: 1, isOpen: false },
            { girls: 0, world: 3, isOpen: false },
        ])("is $isOpen with $girls girls in world $world", ({ girls, world, isOpen }) => {
            setAccount(girls, world);
            switchOn(COLLECT, COLLECT_ALL, MANUAL);
            const { isEventReadable, isEventVisitWanted } = loadScript();

            expect(isEventReadable(EVENT_ID)).toBe(isOpen);
            expect(isEventVisitWanted(EVENT_ID)).toBe(isOpen);
        });

        it.each([
            { state: "with rewards left", tiers: TIERS, isDue: true },
            { state: "with every tier claimed", tiers: ALL_CLAIMED, isDue: false },
        ])("at once after switching on, $state: $isDue", async ({ tiers, isDue }) => {
            showPage({ tiers, hasPass: true });
            const { parse, isEventVisitDue, switchedOn } = loadScript();
            await parse();
            switchOn(COLLECT);
            expect(isEventVisitDue(EVENT_ID)).toBe(false);

            switchedOn(COLLECT);

            expect(isEventVisitDue(EVENT_ID)).toBe(isDue);
        });
    });

    describe("collecting on the event page", () => {
        it.each([
            { list: ["orbs"], hasPass: false, slot: "free 2" },
            { list: ["orbs", "ticket"], hasPass: false, slot: "free 2" },
            { list: ["ticket"], hasPass: false, slot: "free 3" },
            { list: ["ticket"], hasPass: true, slot: "paid 2" },
            { list: ["gems", "orbs"], hasPass: true, slot: "paid 1" },
        ])("claims $slot with the list $list, pass: $hasPass", async ({ list, hasPass, slot }) => {
            showPage({ hasPass });
            switchOn(COLLECT);
            collectList(...list);
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual([slot, "claim"]);
            expect(autoLoop()).toBe("false");
        });

        it("closes the reward popup", async () => {
            showPage({ hasRewardPopup: true });
            switchOn(COLLECT);
            collectList("orbs");
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(popupClicks).toBe(1);
        });

        it("switches the loop back on when no reward popup comes (#1908)", async () => {
            switchOn(COLLECT);
            collectList("orbs");
            const { handlePage } = loadScript();

            await handlePage();
            // 1.1 s for the claim, 60 looks at the popup every 250 ms = 15 s
            await jest.advanceTimersByTimeAsync(17000);

            expect(clicks).toEqual(["free 2", "claim"]);
            expect(autoLoop()).toBe("true");
        });

        it("switches the loop back on when a click handler of the game fails", async () => {
            $(".nc-poa-reward-container .slot").on("click", () => { throw new Error("game"); });
            switchOn(COLLECT);
            collectList("orbs");
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual(["free 2"]);
            expect(autoLoop()).toBe("true");
        });

        it.each([
            { what: "no type of the list", list: `["energy_fight"]` },
            { what: "an empty list", list: "[]" },
            // An imported settings file could store the text "null" (#1846).
            { what: "the text null", list: "null" },
        ])("claims nothing with $what and switches the loop back on", async ({ list }) => {
            switchOn(COLLECT);
            localStorage.setItem(COLLECT_LIST, list);
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual([]);
            expect(autoLoop()).toBe("true");
        });

        it("leaves the loop alone with nothing to claim", async () => {
            showPage({ tiers: ALL_CLAIMED });
            switchOn(COLLECT);
            collectList("gems");
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual([]);
            expect(autoLoop()).toBeNull();
        });

        it("claims nothing with every switch off", async () => {
            collectList("orbs", "ticket");
            const { handlePage, timers } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual([]);
            expect(autoLoop()).toBeNull();
            // The parser may never have run, so the page handler reads the end
            // itself; 2 s of the 9000 are gone in run().
            expect(timers.getSecondsLeft("PoARemainingTime")).toBe(8998);
        });

        it.each([
            { countdown: "2h 0m", hours: "12", list: "[]", expected: ["free 2", "claim"] },
            { countdown: "2h 0m", hours: "12", list: "null", expected: ["free 2", "claim"] },
            { countdown: "22h 0m", hours: "12", list: `["orbs"]`, expected: [] },
            // equal to the window is still outside
            { countdown: "12h 0m", hours: "12", list: "[]", expected: [] },
            // An unknown end keeps the window shut (#1846).
            { countdown: null, hours: "12", list: "[]", expected: [] },
        ])("with collect all $hours h before the end, countdown $countdown and the list $list clicks $expected", async ({ countdown, hours, list, expected }) => {
            showPage({ countdown });
            switchOn(COLLECT_ALL);
            localStorage.setItem(COLLECT_ALL_HOURS, hours);
            localStorage.setItem(COLLECT_LIST, list);
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual(expected);
        });

        it("goes on with a stored manual sweep with every switch off", async () => {
            showPage({ countdown: null, hasPass: true });
            switchOn(MANUAL);
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual(["paid 1", "claim"]);
            expect(localStorage.getItem(MANUAL)).toBe("true");
        });

        it("ends a stored manual sweep with nothing left", async () => {
            showPage({ tiers: ALL_CLAIMED });
            switchOn(MANUAL);
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual([]);
            expect(localStorage.getItem(MANUAL)).toBe("false");
        });

        it("starts once per page load", async () => {
            switchOn(COLLECT);
            collectList("orbs");
            const { handlePage } = loadScript();

            await handlePage();
            await handlePage();
            await run();

            expect(clicks).toEqual(["free 2", "claim"]);
        });

        it("claims nothing when the address does not name the event", async () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "event.html");
            switchOn(COLLECT, SHOW_CLUB);
            collectList("orbs");
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual([]);
            expect($(".hh-club-poa").length).toBe(0);
        });

        it("does nothing for an account that cannot enter the event", async () => {
            setAccount(9, 2);
            switchOn(COLLECT, SHOW_RECAP, SHOW_CLUB);
            collectList("orbs");
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual([]);
            expect($("#PoaCollectAll, #HHPoaRewards, .hh-club-poa").length).toBe(0);
        });

        // The shortcut is a display choice and decides nothing but itself (#1816).
        it.each([{ keys: [COLLECT] }, { keys: [COLLECT, SHOW_CLUB] }])("collects with the switches $keys", async ({ keys }) => {
            switchOn(...keys);
            collectList("orbs");
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(clicks).toEqual(["free 2", "claim"]);
        });
    });

    describe("what the script adds to the event page", () => {
        const collectAllButton = () => $("#poa-content > .tooltipHH #PoaCollectAll");
        const recap = () => $("#poa-content .girls #HHPoaRewards");
        const recapAmounts = () => recap().find(".slot").toArray()
            .map(el => [el.className, $(".amount", el).text()]);
        const clubButtons = () => $("#poa-content .buttons .hh-club-poa");

        it("offers to collect all, whatever the display switches say", async () => {
            const { handlePage } = loadScript();

            await handlePage();
            await handlePage();

            expect(collectAllButton().length).toBe(1);
            expect(collectAllButton().text()).toBe("Collect all");
            expect(recap().length).toBe(0);
        });

        it("draws the button again on the next tick when it is gone", async () => {
            const { handlePage } = loadScript();
            await handlePage();
            collectAllButton().remove();

            await handlePage();

            expect(collectAllButton().length).toBe(1);
        });

        it("offers no button with nothing to claim", async () => {
            showPage({ tiers: ALL_CLAIMED });
            const { handlePage } = loadScript();

            await handlePage();

            expect(collectAllButton().length).toBe(0);
        });

        it("collects on a click, whatever the list says, and stores the manual sweep", async () => {
            collectList();
            const { handlePage } = loadScript();
            await handlePage();

            collectAllButton().trigger("click");
            expect(localStorage.getItem(MANUAL)).toBe("true");
            await run();

            expect(clicks).toEqual(["free 2", "claim"]);
        });

        it.each([
            // before the tier is chosen (550 ms), and between the slot and its button
            { moment: 100 },
            { moment: 800 },
        ])("claims once on a click $moment ms into the automatic sweep, and stores the manual one", async ({ moment }) => {
            switchOn(COLLECT);
            collectList("orbs");
            const { handlePage } = loadScript();
            await handlePage();

            await jest.advanceTimersByTimeAsync(moment);
            collectAllButton().trigger("click");
            await run();

            expect(clicks).toEqual(["free 2", "claim"]);
            expect(localStorage.getItem(MANUAL)).toBe("true");
        });

        it("claims on a click during an automatic sweep that finds nothing on the list", async () => {
            switchOn(COLLECT);
            collectList();
            const { handlePage } = loadScript();
            await handlePage();

            await jest.advanceTimersByTimeAsync(100);
            collectAllButton().trigger("click");
            await run();

            expect(clicks).toEqual(["free 2", "claim"]);
        });

        it.each([
            // orbs 2, ticket 4; the types come from the last tier to the first
            { hasPass: false, amounts: [["slot slot_ticket size_xs", "4"], ["slot slot_orbs size_xs", "2"]] },
            // with the pass: ticket 4 + 3, gems 5
            { hasPass: true, amounts: [["slot slot_ticket size_xs", "7"], ["slot slot_orbs size_xs", "2"], ["slot slot_gems size_xs", "5"]] },
        ])("sums the unclaimed rewards, pass: $hasPass", async ({ hasPass, amounts }) => {
            showPage({ hasPass });
            switchOn(SHOW_RECAP);
            const { handlePage } = loadScript();

            await handlePage();
            await handlePage();

            expect(recap().length).toBe(1);
            expect(recap().find("h1").text()).toBe("Unclaimed rewards");
            expect(recapAmounts()).toEqual(amounts);
        });

        it("adds the shortcut to the Club Champion once", async () => {
            switchOn(SHOW_CLUB);
            const { handlePage } = loadScript();

            await handlePage();
            await handlePage();

            expect(clubButtons().length).toBe(1);
            expect(clubButtons().attr("data-href")).toBe("/club-champion.html");
            expect(clubButtons().text()).toBe("Go To Club Champion");
        });

        it("adds no shortcut with the switch off", async () => {
            const { handlePage } = loadScript();

            await handlePage();

            expect(clubButtons().length).toBe(0);
        });

        it("adds no shortcut in a game without the Club Champion", async () => {
            MockHelper.mockDomain("www.hornyheroes.com", "event.html", `tab=${EVENT_ID}`);
            switchOn(SHOW_CLUB);
            const { handlePage } = loadScript();

            await handlePage();

            expect(clubButtons().length).toBe(0);
        });
    });

    describe("hiding claimed rewards", () => {
        const MIXED: Tier[] = [
            { free: reward("gems", "claimed"), paid: reward("gems", "claimed") },
            { free: reward("gems", "claimed"), paid: reward("gems", "claimable") },
            { free: reward("gems", "claimable"), paid: reward("gems", "locked") },
        ];
        const shownTiers = () => $(".nc-poa-reward-pair").toArray()
            .flatMap((pair, index) => pair.style.display === "none" ? [] : [index + 1]);

        it.each([
            { hasPass: false, shown: [3] },
            { hasPass: true, shown: [2, 3] },
        ])("leaves the tiers $shown, pass: $hasPass", async ({ hasPass, shown }) => {
            showPage({ tiers: MIXED, hasPass });
            switchOn(HIDE_CLAIMED);
            const { handlePage } = loadScript();

            await handlePage();
            expect(shownTiers()).toEqual([1, 2, 3]);
            await jest.advanceTimersByTimeAsync(500);

            expect(shownTiers()).toEqual(shown);
        });

        it("hides a tier that was claimed since the last tick", async () => {
            showPage({ tiers: MIXED });
            switchOn(HIDE_CLAIMED);
            const { handlePage } = loadScript();
            await handlePage();
            await jest.advanceTimersByTimeAsync(500);

            $(".nc-poa-reward-container.claimable").removeClass("claimable").addClass("claimed");
            await handlePage();
            await jest.advanceTimersByTimeAsync(500);

            expect(shownTiers()).toEqual([]);
        });

        it("moves the tape back by the width of the hidden tiers", async () => {
            showPage({ tiers: MIXED });
            switchOn(HIDE_CLAIMED);
            const tape = document.querySelector<HTMLElement>(".scroll-area")!;
            tape.scrollLeft = 500;
            document.querySelectorAll(".nc-poa-reward-pair").forEach(pair => {
                Object.defineProperty(pair, "offsetWidth", { value: 80 });
            });
            const { handlePage } = loadScript();

            await handlePage();
            await jest.advanceTimersByTimeAsync(500);

            // two tiers hidden: 500 - 2 * 80
            expect(tape.scrollLeft).toBe(340);
        });

        it("hides nothing with the switch off", async () => {
            showPage({ tiers: MIXED });
            const { handlePage } = loadScript();

            await handlePage();
            await jest.advanceTimersByTimeAsync(500);

            expect(shownTiers()).toEqual([1, 2, 3]);
        });

        it("hides nothing when the address does not name the event", async () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "event.html");
            showPage({ tiers: MIXED });
            switchOn(HIDE_CLAIMED);
            const { handlePage } = loadScript();

            await handlePage();
            await jest.advanceTimersByTimeAsync(500);

            expect(shownTiers()).toEqual([1, 2, 3]);
        });
    });

    describe("the page of its own", () => {
        const objective = (id: number, picked: number, isCompleted = true) =>
            `<div class="objective ${isCompleted ? "completed" : ""}" data-id="${id}">${`<div class="picked-reward"></div>`.repeat(picked)}</div>`;

        function showOwnPage(isPassLocked: boolean) {
            MockHelper.mockDomain("www.hentaiheroes.com", "path-of-attraction.html");
            MockHelper.mockPage("path_of_attraction", `<div id="path_of_attraction">
                ${isPassLocked ? `<div class="golden-block locked"></div>` : ""}
                <div class="poa container"><div class="all-objectives">
                    ${objective(1, 2)}${objective(2, 1)}${objective(3, 0)}${objective(4, 2, false)}
                </div></div>
            </div>`);
        }

        const shownObjectives = () => $(".objective").toArray()
            .flatMap(el => el.style.display === "none" ? [] : [Number(el.dataset.id)]);

        it.each([
            { isPassLocked: false, isSwitchOn: true, shown: [2, 3, 4] },
            { isPassLocked: true, isSwitchOn: true, shown: [1, 3, 4] },
            { isPassLocked: false, isSwitchOn: false, shown: [1, 2, 3, 4] },
        ])("leaves the objectives $shown, pass locked: $isPassLocked, switch: $isSwitchOn", async ({ isPassLocked, isSwitchOn, shown }) => {
            showOwnPage(isPassLocked);
            if (isSwitchOn) switchOn(HIDE_CLAIMED);
            const { handlePage } = loadScript();

            await handlePage("path_of_attraction");
            expect(shownObjectives()).toEqual([1, 2, 3, 4]);
            await jest.advanceTimersByTimeAsync(500);

            expect(shownObjectives()).toEqual(shown);
        });
    });
});
