import { loadEventScript } from "../../testHelpers/EventScript";
import { MockHelper } from "../../testHelpers/MockHelpers";
import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";

// Double Penetration through its callers: the event parser, the event's
// "worth a visit" answer and the page handler of the event page.

const PREFIX = "HHAuto_";
const COLLECT = PREFIX + "Setting_autodpEventCollect";
const COLLECT_ALL = PREFIX + "Setting_autodpEventCollectAll";
const COLLECT_LIST = PREFIX + "Setting_autodpEventCollectablesList";
const SHOW_RECAP = PREFIX + "Setting_showRewardsRecap";
const SHOW_CLUB = PREFIX + "Setting_showClubButtonInPoa";
const AUTO_LOOP = PREFIX + "Temp_autoLoop";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

// The collect list of the player is the only thing that tells the tiers apart.
const TIERS = [
    { tier: 1, free: "gems", freeAmount: 2, paid: "orbs", paidAmount: 1 },
    { tier: 2, free: "orbs", freeAmount: 3, paid: "gems", paidAmount: 8 },
    { tier: 3, free: "gems", freeAmount: 4, paid: "gems", paidAmount: 16 },
];

const slot = (type: string, amount: number) => `<div class="slot slot_${type}"><div class="amount">${amount}</div></div>`;

const championGoal = (kind: string) =>
    `<div class="${kind}-objective"><div class="redirect-buttons"><button data-href="/champions-map.html"></button></div></div>`;

interface PageOptions {
    countdown?: string | null;
    isPassBlocked?: boolean;
}

let clicked: string[] = [];

function showPage({ countdown = "2h 30m", isPassBlocked = false }: PageOptions = {}) {
    const timer = countdown === null ? ""
        : `<div class="nc-panel"><div class="timer"><span rel="expires">${countdown}</span></div></div>`;
    const tiers = TIERS.map(t => `<div class="tier-container">
            <div class="free-slot">${slot(t.free, t.freeAmount)}</div>
            <div class="tier-level"><button rel="reward-claim" tier="${t.tier}" class="purple_button_L display-block">Claim</button></div>
            <div class="paid-slot">${slot(t.paid, t.paidAmount)}</div>
        </div>`).join("");
    MockHelper.mockPage("event", `<div id="contains_all"><div id="events">
        <div class="events-list"><a class="event-title active" href="/event.html?tab=dp_event_1">Event Name</a></div>
        ${timer}
        <div id="dp-content">
            <div class="left-container"><div class="objectives-container">${championGoal("hard")}${championGoal("easy")}</div></div>
            ${isPassBlocked ? `<div class="nc-poa-tape-blocker"></div>` : ""}
            <div class="tiers-container">
                <div class="player-potions"></div>
                <div class="player-progression-container">${tiers}</div>
            </div>
            <div class="right-container"></div>
        </div>
    </div></div>`);
    document.querySelectorAll('button[rel="reward-claim"]').forEach(button => {
        button.addEventListener("click", () => clicked.push(button.getAttribute("tier")!));
    });
}

// The recap and the page handler run once per page load, so each test loads the
// modules anew.
function loadScript() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const { isEventVisitWanted, visitEvent } = loadEventScript();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    timers.setTimers({});
    return {
        timers,
        parse: () => visitEvent(),
        isEventVisitWanted,
        handlePage: () => handlePageSpecific({ currentPage: "event", lastActionPerformed: "none" } as unknown as AutoLoopContext),
    };
}

describe("Double Penetration", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    const storedEntry = () => JSON.parse(sessionStorage.getItem(PREFIX + "Temp_eventsList") ?? "{}")["dp_event_1"];
    const autoLoop = () => sessionStorage.getItem(AUTO_LOOP);
    const switchOn = (...keys: string[]) => keys.forEach(key => localStorage.setItem(key, "true"));
    const collectList = (...types: string[]) => localStorage.setItem(COLLECT_LIST, JSON.stringify(types));

    // Runs the claims one step at a time, so that the timer set after the last
    // one is read in the same moment.
    async function finishClaims() {
        for (let step = 0; step < 200 && autoLoop() === "false"; step++) {
            await jest.advanceTimersByTimeAsync(100);
        }
    }

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // randomInterval(3600, 4000) = floor(0.5 * 401 + 3600) = 3800
        // randomInterval(60, 180) = floor(0.5 * 121 + 60) = 120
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
        clicked = [];
        MockHelper.mockDomain("www.hentaiheroes.com", "event.html", "tab=dp_event_1");
        MockHelper.mockHeroLevel(500);
        showPage();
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
        it("takes the end of the event from the countdown", async () => {
            const { parse, timers } = loadScript();

            await parse();

            // 2 * 3600 + 30 * 60 = 9000
            expect(timers.getSecondsLeft("eventDPGoing")).toBe(9000);
            expect(storedEntry()).toEqual({
                id: "dp_event_1",
                type: "doublePenetration",
                seconds_before_end: NOW + 9000000,
                next_refresh: NOW + 3800000,
                isCompleted: false,
            });
        });

        it("counts an hour on a tab without a countdown", async () => {
            showPage({ countdown: null });
            const { parse, timers } = loadScript();

            await parse();

            expect(timers.getSecondsLeft("eventDPGoing")).toBe(3600);
            expect(storedEntry().seconds_before_end).toBe(NOW + 3600000);
        });
    });

    describe("collecting after the entry", () => {
        it("claims the tiers whose open rewards are all on the list", async () => {
            switchOn(COLLECT);
            collectList("gems");
            const { parse, timers } = loadScript();

            await parse();
            expect(autoLoop()).toBe("false");
            await finishClaims();

            // Tier 1 has orbs in the pass half, tier 2 orbs in the free half.
            expect(clicked).toEqual(["3"]);
            expect(autoLoop()).toBe("true");
            // 6 h + 120
            expect(timers.getSecondsLeft("nextDpEventCollectTime")).toBe(21720);
        });

        it("counts the free half alone while the pass is blocked", async () => {
            showPage({ isPassBlocked: true });
            switchOn(COLLECT);
            collectList("gems");
            const { parse } = loadScript();

            await parse();
            await finishClaims();

            expect(clicked).toEqual(["1", "3"]);
            expect(autoLoop()).toBe("true");
        });

        it("sets the timer and switches the loop on again with nothing to claim", async () => {
            switchOn(COLLECT);
            collectList("xp");
            const { parse, timers } = loadScript();

            await parse();

            expect(clicked).toEqual([]);
            expect(autoLoop()).toBe("true");
            expect(timers.getSecondsLeft("nextDpEventCollectTime")).toBe(21720);
        });

        it("goes on and retries in an hour when a tier has no claim button", async () => {
            document.querySelector(`button[tier="2"]`)!.removeAttribute("rel");
            switchOn(COLLECT);
            collectList("gems");
            const { parse, timers } = loadScript();

            await parse();

            expect(clicked).toEqual([]);
            expect(autoLoop()).toBe("true");
            // Left run out, the timer would make the page due again at once.
            expect(timers.getSecondsLeft("nextDpEventCollectTime")).toBe(3800);
        });

        it("waits for the collect timer", async () => {
            switchOn(COLLECT);
            collectList("gems");
            const { parse, timers } = loadScript();
            timers.setTimer("nextDpEventCollectTime", 600);

            await parse();

            expect(clicked).toEqual([]);
            expect(autoLoop()).toBeNull();
        });

        it("takes every tier with collect all inside the window before the end", async () => {
            switchOn(COLLECT_ALL);
            collectList();
            const { parse } = loadScript();

            // 9000 s left, the window opens 12 h = 43200 s before the end.
            await parse();
            await finishClaims();

            expect(clicked).toEqual(["1", "2", "3"]);
            expect(autoLoop()).toBe("true");
        });

        it("leaves collect all alone outside the window", async () => {
            showPage({ countdown: "2d 0h" });
            switchOn(COLLECT_ALL);
            const { parse, timers } = loadScript();

            // 2 * 86400 = 172800 s left
            await parse();
            await jest.advanceTimersByTimeAsync(10000);

            expect(clicked).toEqual([]);
            expect(autoLoop()).toBeNull();
            expect(timers.getTimer("nextDpEventCollectTime")).toBe(-1);
        });

        it("claims nothing with both switches off", async () => {
            collectList("gems", "orbs");
            const { parse } = loadScript();

            await parse();
            await jest.advanceTimersByTimeAsync(10000);

            expect(clicked).toEqual([]);
            expect(autoLoop()).toBeNull();
        });
    });

    describe("worth a visit", () => {
        it.each([
            { keys: [] as string[], isEnabled: false },
            { keys: [COLLECT], isEnabled: true },
            { keys: [COLLECT_ALL], isEnabled: true },
        ])("is $isEnabled with the switches $keys", ({ keys, isEnabled }) => {
            switchOn(...keys);
            expect(loadScript().isEventVisitWanted("dp_event_1")).toBe(isEnabled);
        });
    });

    describe("on the event page", () => {
        const recap = () => $("#dp-content .right-container #HHDpRewards");
        const recapAmounts = () => recap().find(".slot").toArray()
            .map(el => [el.className, $(".amount", el).text()]);
        const collectAllButton = () => $("#dp-content .tiers-container .player-potions #dpCollectAll");
        const clubButtons = (kind: string) => $(`.${kind}-objective .redirect-buttons .hh-club-poa`);

        it("shows the unclaimed rewards of both halves and the button to collect all", async () => {
            switchOn(SHOW_RECAP);
            const { handlePage } = loadScript();

            await handlePage();

            // gems: 2 + 8 + 4 + 16 = 30, orbs: 1 + 3 = 4
            expect(recapAmounts()).toEqual([
                ["slot slot_gems size_xs", "30"],
                ["slot slot_orbs size_xs", "4"],
            ]);
            expect(recap().find("h1").text()).toBe("Unclaimed rewards");
            expect(collectAllButton().text()).toBe("Collect all");
        });

        it("counts the free half alone while the pass is blocked", async () => {
            showPage({ isPassBlocked: true });
            switchOn(SHOW_RECAP);
            const { handlePage } = loadScript();

            await handlePage();

            // gems: 2 + 4 = 6, orbs: 3
            expect(recapAmounts()).toEqual([
                ["slot slot_gems size_xs", "6"],
                ["slot slot_orbs size_xs", "3"],
            ]);
        });

        it("claims every tier on a click, whatever the list says", async () => {
            switchOn(SHOW_RECAP);
            collectList();
            const { handlePage } = loadScript();
            await handlePage();

            collectAllButton().trigger("click");
            expect(autoLoop()).toBe("false");
            await finishClaims();

            expect(clicked).toEqual(["1", "2", "3"]);
            expect(autoLoop()).toBe("true");
        });

        it("claims what a first run left open on a second click", async () => {
            switchOn(SHOW_RECAP);
            const { handlePage } = loadScript();
            await handlePage();
            collectAllButton().trigger("click");
            await finishClaims();
            $(`button[tier="1"], button[tier="2"]`).remove();
            clicked = [];

            collectAllButton().trigger("click");
            await finishClaims();

            expect(clicked).toEqual(["3"]);
            expect(autoLoop()).toBe("true");
        });

        it("claims every tier once when the button is clicked again meanwhile", async () => {
            switchOn(SHOW_RECAP);
            const { handlePage } = loadScript();
            await handlePage();

            collectAllButton().trigger("click");
            await jest.advanceTimersByTimeAsync(100);
            collectAllButton().trigger("click");
            await finishClaims();
            await jest.advanceTimersByTimeAsync(20000);

            expect(clicked).toEqual(["1", "2", "3"]);
        });

        it("shows neither without the recap switch", async () => {
            const { handlePage } = loadScript();

            await handlePage();

            expect(recap().length).toBe(0);
            expect(collectAllButton().length).toBe(0);
        });

        it("adds the club champion buttons once", async () => {
            switchOn(SHOW_CLUB);
            const { handlePage } = loadScript();

            await handlePage();
            await handlePage();

            for (const kind of ["hard", "easy"]) {
                expect(clubButtons(kind).length).toBe(1);
                expect(clubButtons(kind).attr("data-href")).toBe("/club-champion.html");
                expect(clubButtons(kind).text()).toBe("Go To Club Champion");
            }
        });

        it("adds no club champion button without its switch", async () => {
            const { handlePage } = loadScript();

            await handlePage();

            expect($(".hh-club-poa").length).toBe(0);
        });

        it("does not draw again on a second pass of the same page load", async () => {
            switchOn(SHOW_RECAP);
            const { handlePage } = loadScript();
            await handlePage();
            recap().remove();
            collectAllButton().remove();

            await handlePage();

            expect(recap().length).toBe(0);
            expect(collectAllButton().length).toBe(0);
        });

        it("does nothing while the address names no Double Penetration tab", async () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "event.html");
            switchOn(SHOW_RECAP, SHOW_CLUB);
            const { handlePage } = loadScript();

            await handlePage();

            expect(recap().length).toBe(0);
            expect(collectAllButton().length).toBe(0);
            expect($(".hh-club-poa").length).toBe(0);
        });

        it("does nothing below the level of the event", async () => {
            MockHelper.mockHeroLevel(39);
            switchOn(SHOW_RECAP, SHOW_CLUB);
            const { handlePage } = loadScript();

            await handlePage();

            expect(recap().length).toBe(0);
            expect(collectAllButton().length).toBe(0);
            expect($(".hh-club-poa").length).toBe(0);
        });
    });
});
