import { loadEventScript } from "../../testHelpers/EventScript";
import { MockHelper } from "../../testHelpers/MockHelpers";
import { pageGlobals } from "../../testHelpers/PageGlobals";
import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";

// Lively Scene through its callers: the event parser, the event's "worth a
// visit" answer and the page handler of the event page.
//
// A claim ends with the close of the reward popup, which reloads the page, so
// one page load yields one claim at most and the sweep has to be picked up
// again (#1857):
// - by the page handler on every load of the event page, because the parser
//   only runs when the pipeline visits the page or plusEvent is on;
// - by the pipeline, for which a claim marks the event stale again;
// - in time, because the next refresh stays inside the event.
//
// In the game the button of the side panel becomes claimable only after the
// click on the piece. jsdom runs none of the game's handlers, so it is
// claimable from the start.

const PREFIX = "HHAuto_";
const EVENT_ID = "lively_scene_event_1";
const COLLECT = PREFIX + "Setting_autoLivelySceneEventCollect";
const COLLECT_ALL = PREFIX + "Setting_autoLivelySceneEventCollectAll";
const COLLECT_LIST = PREFIX + "Setting_autoLivelySceneEventCollectablesList";
const SHOW_RECAP = PREFIX + "Setting_showRewardsRecap";
const MANUAL = PREFIX + "Temp_lseManualCollectAll";
const AUTO_LOOP = PREFIX + "Temp_autoLoop";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

interface Piece {
    id: number;
    type?: string;
    isShards?: boolean;
    isUnlocked?: boolean;
    isClaimed?: boolean;
}

const PIECES: Piece[] = [
    { id: 1, type: "gems" },
    { id: 2, type: "orbs" },
    { id: 3, isShards: true },
];

interface PageOptions {
    pieces?: Piece[];
    countdown?: string | null;
    hasRewardPopup?: boolean;
    hasData?: boolean;
}

let pieceClicks: string[] = [];
let claimClicks = 0;
let popupClicks = 0;

function showPage({ pieces = PIECES, countdown = "2h 30m", hasRewardPopup = false, hasData = true }: PageOptions = {}) {
    const timer = countdown === null ? ""
        : `<div class="nc-panel"><div class="timer"><span rel="expires">${countdown}</span></div></div>`;
    const svg = pieces.map(p => {
        const state = p.isClaimed ? "claimed" : p.isUnlocked === false ? "locked" : "claimable";
        return `<g id="puzzle_piece_${p.id}" class="puzzle_piece ${state}"><image x="10" y="20"/></g>`;
    }).join("");
    MockHelper.mockPage("event", `<div id="contains_all"><div id="events">
        <div class="events-list"><a class="event-title active" href="/event.html?tab=${EVENT_ID}">Event Name</a></div>
        ${timer}
        <div id="lse_content">
            <div id="puzzle_template"><svg>${svg}</svg></div>
            <div class="lse_side_panel"><button class="purple_button_L claimable">Collect</button></div>
        </div>
    </div></div>
    ${hasRewardPopup ? `<div id="rewards_popup"><button class="blue_button_L">Ok</button></div>` : ""}`);
    pageGlobals.current_event = hasData ? {
        event_data: {
            puzzle_pieces: pieces.map(p => ({
                id_piece: p.id,
                reward: p.isShards ? { loot: true, shards: [{}] } : { loot: true, rewards: [{ type: p.type, value: 1 }] },
                reward_unlocked: p.isUnlocked !== false,
                reward_claimed: p.isClaimed === true,
            })),
        },
    } : {};
    $(".puzzle_piece").on("click", function () { pieceClicks.push(this.id); });
    $(".lse_side_panel button").on("click", () => { claimClicks++; });
    $("#rewards_popup button").on("click", () => { popupClicks++; });
}

// The sweep and the page handler run once per page load, so each test loads the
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

describe("Lively Scene", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = Element.prototype.getClientRects;

    const storedEntry = () => JSON.parse(sessionStorage.getItem(PREFIX + "Temp_eventsList") ?? "{}")[EVENT_ID];
    const autoLoop = () => sessionStorage.getItem(AUTO_LOOP);
    const switchOn = (...keys: string[]) => keys.forEach(key => localStorage.setItem(key, "true"));
    const collectList = (...types: string[]) => localStorage.setItem(COLLECT_LIST, JSON.stringify(types));

    // Long enough for the two pauses of a claim (300 + 550 ms), short of the
    // 15 s after which a missing popup restarts the loop.
    const run = () => jest.advanceTimersByTimeAsync(2000);

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // randomInterval(3600, 4000) = floor(0.5 * 401 + 3600) = 3800
        // randomInterval(60, 180) = floor(0.5 * 121 + 60) = 120
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        // jsdom lays nothing out; jQuery's :visible needs a client rect. The
        // pieces are SVG elements, so this is set on Element.
        Element.prototype.getClientRects = function (this: Element) {
            return (this.closest(`[style*="display: none"]`) ? [] : [{}]) as unknown as DOMRectList;
        };
        localStorage.clear();
        sessionStorage.clear();
        // On by default.
        localStorage.setItem(SHOW_RECAP, "false");
        pieceClicks = [];
        claimClicks = 0;
        popupClicks = 0;
        MockHelper.mockDomain("www.hentaiheroes.com", "event.html", `tab=${EVENT_ID}`);
        MockHelper.mockHeroLevel(500);
        showPage();
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        Element.prototype.getClientRects = savedRects;
        document.body.innerHTML = "";
        delete unsafeWindow.current_event;
        restoreLocation();
    });

    describe("the entry in the event list", () => {
        it("takes the end of the event from the countdown", async () => {
            const { parse, timers } = loadScript();

            await parse();

            // 2 * 3600 + 30 * 60 = 9000; half of it is above 3800
            expect(timers.getSecondsLeft("eventLivelySceneGoing")).toBe(9000);
            expect(storedEntry()).toEqual({
                id: EVENT_ID,
                type: "livelyscene",
                seconds_before_end: NOW + 9000000,
                next_refresh: NOW + 3800000,
                isCompleted: false,
            });
        });

        it.each([
            // 19 * 60 + 47 = 1187; half of it, rounded down
            { countdown: "19m 47s", seconds: 1187, refresh: 593 },
            // half of 90 is below the minimum of 60
            { countdown: "1m 30s", seconds: 90, refresh: 60 },
            // 2 * 86400 = 172800
            { countdown: "2d 0h", seconds: 172800, refresh: 3800 },
            // no countdown counts as 3600, half of it is 1800
            { countdown: null, seconds: 3600, refresh: 1800 },
        ])("refreshes after $refresh s with the countdown $countdown", async ({ countdown, seconds, refresh }) => {
            showPage({ countdown });
            const { parse, timers } = loadScript();

            await parse();

            expect(timers.getSecondsLeft("eventLivelySceneGoing")).toBe(seconds);
            expect(storedEntry().seconds_before_end).toBe(NOW + seconds * 1000);
            expect(storedEntry().next_refresh).toBe(NOW + refresh * 1000);
        });

        it.each([
            { pieces: [{ id: 1, isClaimed: true }], isCompleted: true },
            { pieces: [{ id: 1, isClaimed: true }, { id: 2, isUnlocked: false }], isCompleted: false },
            { pieces: [{ id: 1, isClaimed: true }, { id: 2, type: "gems" }], isCompleted: false },
        ])("is completed: $isCompleted with the pieces $pieces", async ({ pieces, isCompleted }) => {
            showPage({ pieces });
            const { parse } = loadScript();

            await parse();

            expect(storedEntry().isCompleted).toBe(isCompleted);
        });
    });

    describe("collecting after the entry", () => {
        it.each([
            { list: ["orbs"], claimed: "puzzle_piece_2" },
            { list: ["girl_shards"], claimed: "puzzle_piece_3" },
            { list: ["orbs", "gems"], claimed: "puzzle_piece_1" },
        ])("claims $claimed, the first piece of $list", async ({ list, claimed }) => {
            switchOn(COLLECT);
            collectList(...list);
            const { parse } = loadScript();

            await parse();
            await run();

            expect(pieceClicks).toEqual([claimed]);
            expect(claimClicks).toBe(1);
        });

        it("switches the loop off and marks the event stale with a claim", async () => {
            switchOn(COLLECT);
            collectList("gems");
            const { parse } = loadScript();

            await parse();
            await run();

            expect(autoLoop()).toBe("false");
            expect(storedEntry().next_refresh).toBe(0);
        });

        it("closes the reward popup", async () => {
            showPage({ hasRewardPopup: true });
            switchOn(COLLECT);
            collectList("gems");
            const { parse } = loadScript();

            await parse();
            await run();

            expect(popupClicks).toBe(1);
        });

        it.each([
            { what: "the piece is missing on the page", breakPage: () => $(".puzzle_piece").remove() },
            { what: "the claim button is missing", breakPage: () => $(".lse_side_panel button").remove() },
            {
                what: "a click handler of the game fails",
                breakPage: () => $(".puzzle_piece").on("click", () => { throw new Error("game"); }),
            },
        ])("goes on and retries in an hour when $what", async ({ breakPage }) => {
            breakPage();
            switchOn(COLLECT, MANUAL);
            collectList("gems");
            const { parse, timers } = loadScript();

            await parse();
            await run();

            expect(claimClicks).toBe(0);
            expect(autoLoop()).toBe("true");
            // 3800, less the up to 2 s of run() since the sweep ended. Left run
            // out, the timer would make the page due again at once.
            expect(timers.getSecondsLeft("nextLivelySceneEventCollectTime")).toBeGreaterThanOrEqual(3798);
            expect(timers.getSecondsLeft("nextLivelySceneEventCollectTime")).toBeLessThanOrEqual(3800);
            expect(localStorage.getItem(MANUAL)).toBe("false");
        });

        it("claims nothing while the collect timer runs, and leaves the timer as it is", async () => {
            switchOn(COLLECT);
            collectList("gems");
            const { parse, timers } = loadScript();
            timers.setTimer("nextLivelySceneEventCollectTime", 600);

            await parse();
            await run();

            expect(pieceClicks).toEqual([]);
            // 600, 2 s of them gone in run()
            expect(timers.getSecondsLeft("nextLivelySceneEventCollectTime")).toBe(598);
        });

        it("sets the timer and ends the manual sweep with nothing to claim", async () => {
            switchOn(COLLECT);
            collectList("xp");
            localStorage.setItem(MANUAL, "false");
            const { parse, timers } = loadScript();

            await parse();
            await run();

            expect(pieceClicks).toEqual([]);
            expect(timers.getSecondsLeft("nextLivelySceneEventCollectTime")).toBe(21718);
            expect(localStorage.getItem(MANUAL)).toBe("false");
            expect(autoLoop()).toBeNull();
            expect(storedEntry().next_refresh).toBe(NOW + 3800000);
        });

        it("takes any piece with collect all inside the window before the end", async () => {
            switchOn(COLLECT_ALL);
            collectList();
            const { parse } = loadScript();

            // 9000 s left, the window opens 12 h = 43200 s before the end.
            await parse();
            await run();

            expect(pieceClicks).toEqual(["puzzle_piece_1"]);
        });

        it("leaves collect all alone outside the window", async () => {
            showPage({ countdown: "2d 0h" });
            switchOn(COLLECT_ALL);
            const { parse, timers } = loadScript();

            await parse();
            await run();

            expect(pieceClicks).toEqual([]);
            expect(timers.getTimer("nextLivelySceneEventCollectTime")).toBe(-1);
        });

        it("claims nothing with every switch off", async () => {
            collectList("gems", "orbs");
            const { parse, timers } = loadScript();

            await parse();
            await run();

            expect(pieceClicks).toEqual([]);
            expect(autoLoop()).toBeNull();
            expect(timers.getTimer("nextLivelySceneEventCollectTime")).toBe(-1);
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
            expect(loadScript().isEventVisitWanted(EVENT_ID)).toBe(isEnabled);
        });
    });

    describe("on the event page", () => {
        const collectAllButton = () => $("#lse_content .tooltipHH #LivelySceneCollectAll");
        const icons = () => $(".puzzle_piece image[href]").toArray().map(image =>
            [image.parentElement!.id, ...["href", "x", "y", "width", "height", "visibility"].map(name => image.getAttribute(name))]);

        it("resumes collect all inside the window before the end", async () => {
            switchOn(COLLECT_ALL);
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(pieceClicks).toEqual(["puzzle_piece_1"]);
            expect(autoLoop()).toBe("false");
        });

        it("resumes a stored manual sweep with every switch off", async () => {
            switchOn(MANUAL);
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(pieceClicks).toEqual(["puzzle_piece_1"]);
            expect(localStorage.getItem(MANUAL)).toBe("true");
        });

        it("ends a stored manual sweep with nothing left", async () => {
            showPage({ pieces: [{ id: 1, isClaimed: true }] });
            switchOn(MANUAL);
            const { handlePage, timers } = loadScript();

            await handlePage();
            await run();

            expect(pieceClicks).toEqual([]);
            expect(localStorage.getItem(MANUAL)).toBe("false");
            expect(timers.getSecondsLeft("nextLivelySceneEventCollectTime")).toBe(21718);
        });

        it.each([
            { keys: [MANUAL] },
            { keys: [MANUAL, SHOW_RECAP] },
        ])("ends a stored manual sweep when the pieces cannot be read, switches: $keys", async ({ keys }) => {
            showPage({ hasData: false });
            switchOn(...keys);
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(pieceClicks).toEqual([]);
            expect(localStorage.getItem(MANUAL)).toBe("false");
        });

        it("claims nothing without a collect mode", async () => {
            collectList("gems");
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(pieceClicks).toEqual([]);
            expect(autoLoop()).toBeNull();
        });

        it("claims nothing outside the window before the end", async () => {
            // 5 * 3600 = 18000 s left, the window opens 1 h before the end.
            showPage({ countdown: "5h 0m" });
            switchOn(COLLECT_ALL);
            localStorage.setItem(PREFIX + "Setting_collectAllTimer", "1");
            const { handlePage } = loadScript();

            await handlePage();
            await run();

            expect(pieceClicks).toEqual([]);
        });

        it("claims once when parser and handler run on the same page load", async () => {
            switchOn(COLLECT_ALL);
            const { handlePage, parse } = loadScript();

            const handled = handlePage();
            await parse();
            await handled;
            await run();

            expect(pieceClicks).toEqual(["puzzle_piece_1"]);
            expect(claimClicks).toBe(1);
        });

        it("marks the event stale with a claim of the handler", async () => {
            const { handlePage, parse } = loadScript();
            await parse();
            expect(storedEntry().next_refresh).toBe(NOW + 3800000);
            switchOn(COLLECT_ALL);

            await handlePage();
            await run();

            expect(storedEntry().next_refresh).toBe(0);
        });

        it("leaves the event list alone when the handler claims nothing", async () => {
            showPage({ pieces: [{ id: 1, isClaimed: true }] });
            const { handlePage, parse } = loadScript();
            await parse();
            switchOn(COLLECT_ALL);

            await handlePage();
            await run();

            expect(pieceClicks).toEqual([]);
            expect(storedEntry().next_refresh).toBe(NOW + 3800000);
        });

        it("marks the unclaimed pieces and offers to collect all", async () => {
            showPage({
                pieces: [
                    { id: 1, type: "energy_kiss" },
                    { id: 2, isShards: true },
                    { id: 3, type: "ticket" },
                    { id: 4, type: "gems" },
                    { id: 5, type: "energy_fight", isClaimed: true },
                    { id: 6, type: "energy_fight", isUnlocked: false },
                ],
            });
            switchOn(SHOW_RECAP);
            const { handlePage } = loadScript();

            await handlePage();

            // x of the icon: 10 of the chest + 45
            expect(icons()).toEqual([
                ["puzzle_piece_1", "/images/pictures/design/ic_kiss.png", "55", "20", "18", "18", "visible"],
                ["puzzle_piece_2", "/images/pictures/design/shards.png", "55", "20", "18", "18", "visible"],
                ["puzzle_piece_3", "/images//pictures/design/champion_ticket.png", "55", "20", "18", "18", "visible"],
            ]);
            expect(collectAllButton().text()).toBe("Collect all");
        });

        it("offers to collect all without the recap switch, and marks nothing", async () => {
            showPage({ pieces: [{ id: 1, type: "energy_kiss" }] });
            const { handlePage } = loadScript();

            await handlePage();

            expect(icons()).toEqual([]);
            expect(collectAllButton().length).toBe(1);
        });

        it("offers no button with nothing to claim", async () => {
            showPage({ pieces: [{ id: 1, isClaimed: true }] });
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

            expect(pieceClicks).toEqual(["puzzle_piece_1"]);
            expect(claimClicks).toBe(1);
        });

        it("does not draw again on a second pass of the same page load", async () => {
            showPage({ pieces: [{ id: 1, type: "energy_kiss" }] });
            switchOn(SHOW_RECAP);
            const { handlePage } = loadScript();
            await handlePage();
            collectAllButton().remove();
            $(".puzzle_piece image[href]").remove();

            await handlePage();

            expect(collectAllButton().length).toBe(0);
            expect(icons()).toEqual([]);
        });
    });
});
