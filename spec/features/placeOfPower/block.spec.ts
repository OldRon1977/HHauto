import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { storeHaremSize } from "../../testHelpers/HaremSize";
import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const MINUTE = 60;
const HOUR = 60 * MINUTE;

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "home",
        ...changes,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readSetting = (name: string) => localStorage.getItem(`HHAuto_Setting_${name}`);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);

// The page navigation can be scheduled once per page load, so each test loads the script anew.
// The block is asked the way the scheduler asks it, through the pipeline.
function loadPage() {
    jest.resetModules();
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const tracker = require("../../../src/game/ajaxTracker") as typeof import("../../../src/game/ajaxTracker");
    const { kickAutoLoop, setAutoLoopKick } = require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
    const kick = jest.fn();
    setAutoLoopKick(kick);
    const block = pipeline.find(({ name }) => name === "handlePlaceOfPower")!;
    return {
        kick,
        /** Runs the block inside a tick, as the loop does. */
        runInTick: async () => {
            kick.mockImplementationOnce(() => block.steps[0].fn(makeContext()));
            kickAutoLoop(0);
            await jest.advanceTimersByTimeAsync(120_000);
        },
        tracker,
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        /** Runs the block to its end. isDone: it gives the slot up although it has acted. */
        run: async () => {
            const context = makeContext();
            const run = block.steps[0].fn(context);
            await jest.advanceTimersByTimeAsync(60_000);
            const result = await run;
            return { isOk: result.ok, isBusy: context.busy, isDone: result.ok && result.done === true };
        },
        /** Seconds from the start of the test to the end of the timer, undefined when it is not set. */
        readTimer: (name: string) => {
            const end = timers.getTimer(name);
            return end === -1 ? undefined : (end - NOW) / 1000;
        },
        setTimer: timers.setTimer,
    };
}

/** The addresses the script goes to; only the log has the whole ones. */
const readTargets = () => [...Object.values({ ...sessionStorage }).join("\n").matchAll(/GotoPage : (\S+) in/g)].map(([, url]) => url);

let clicks: string[] = [];
/** Notes the clicks on an element with the ms since the start of the test. */
const noteClicks = (selector: string, name: string) => {
    $(selector).on("click", () => { clicks.push(`${name} ${Date.now() - NOW}`); });
};

interface Place {
    id: number;
    status?: "can_start" | "in_progress" | "pending_reward";
    remaining?: string;
    hasClaimButton?: boolean;
}

/** The page with all places. */
function showList(places: Place[], search = "tab=pop") {
    MockHelper.mockDomain("www.hentaiheroes.com", "activities.html", search);
    MockHelper.mockPage("activities", `<div id="pop_info"><div class="pop_list">${places.map((place) => `
        <div class="pop_thumb pop_thumb_expanded" pop_id="${place.id}" status="${place.status ?? "in_progress"}">
            ${place.remaining ? `<div class="pop_thumb_remaining"><span>${place.remaining}</span></div>` : ""}
            ${place.hasClaimButton ? `<button rel="pop_thumb_claim" class="purple_button_L"></button>` : ""}
        </div>`).join("")}</div></div>`);
    places.filter((place) => place.hasClaimButton)
        .forEach(({ id }) => { noteClicks(`[pop_id="${id}"] button`, `claim ${id}`); });
}

/** The page of a single place. */
function showPlace(id: number, body: string) {
    MockHelper.mockDomain("www.hentaiheroes.com", "activities.html", `tab=pop&pop_id=${id}`);
    MockHelper.mockPage("activities", body);
    noteClicks("button[rel='pop_claim']", "claim");
    noteClicks("button[rel='pop_auto_assign']", "assign");
    noteClicks("button[rel='pop_action']", "start");
    $("[girl]").on("click", function () { clicks.push(`girl ${$(this).attr("girl")} ${Date.now() - NOW}`); });
}

const ASSIGN = `<button rel="pop_auto_assign" class="blue_button_L"></button>`;
const START = `<button rel="pop_action" class="blue_button_L"></button>`;
const START_DISABLED = `<button rel="pop_action" class="blue_button_L" disabled></button>`;
const TWO_GIRLS = `<div class="grid_view"><div class="not_selected" girl="11" skill="600"></div><div class="not_selected" girl="12" skill="900"></div></div>`;

const showReward = () => {
    $("body").append(`<div id="rewards_popup"><button class="blue_button_L">OK</button></div>`);
    noteClicks("#rewards_popup button", "close reward");
};

/** A click on the element sends a request that is answered after the time. */
function sendOnClick(selector: string, answerAfterMs: number) {
    class FakeXhr {
        private onAnswer: () => void = () => undefined;
        open() { /* nothing to open */ }
        addEventListener(_event: string, listener: () => void) { this.onAnswer = listener; }
        send() { setTimeout(() => { this.onAnswer(); }, answerAfterMs); }
    }
    window.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
    $(selector).on("click", () => {
        const request = new window.XMLHttpRequest();
        request.open("POST", "/ajax.php");
        request.send();
    });
}

describe("the block of the places of power", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;
    const savedInnerText = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "innerText");
    const realXhr = window.XMLHttpRequest;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom cannot navigate and says so.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        // jsdom lays nothing out: jQuery's :visible needs a client rect, and innerText is missing.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        Object.defineProperty(HTMLElement.prototype, "innerText", {
            configurable: true,
            get(this: HTMLElement) { return this.textContent; },
        });
        localStorage.clear();
        sessionStorage.clear();
        clicks = [];
        setTemp("autoLoop", "true");
        setSetting("autoPowerPlaces", "true");
        setSetting("autoPowerPlacesIndexFilter", "1;2;3");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(100);
        (unsafeWindow.shared!.Hero!.infos as unknown as { questing: object }).questing = { id_world: 3 };
        storeHaremSize(10);
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        if (savedInnerText) Object.defineProperty(HTMLElement.prototype, "innerText", savedInnerText);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>).innerText;
        window.XMLHttpRequest = realXhr;
        delete unsafeWindow.shared;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("is ready", () => {
        it("when it is time to look, or while there are places to start", () => {
            const { isReady, setTimer } = loadPage();
            expect(isReady()).toBe(true);
            setTimer("minPowerPlacesTime", 60);
            expect(isReady()).toBe(false);
            setTemp("PopToStart", "[]");
            expect(isReady()).toBe(false);
            setTemp("PopToStart", "[2]");
            expect(isReady()).toBe(true);
        });

        it("not while switched off", () => {
            setSetting("autoPowerPlaces", "false");
            expect(loadPage().isReady()).toBe(false);
        });

        it("not in a game without places of power", () => {
            MockHelper.mockDomain("www.hornyheroes.com", "home.html");
            expect(loadPage().isReady()).toBe(false);
        });

        it("not before the account has them, except on the page itself", () => {
            storeHaremSize(9);
            expect(loadPage().isReady()).toBe(false);
            showList([{ id: 1 }]);
            expect(loadPage().isReady()).toBe(true);
        });

        it("not while the loop is held or something else runs, but during a contest", () => {
            const { isReady } = loadPage();
            expect(isReady({ busy: true })).toBe(false);
            expect(isReady({ lastActionPerformed: "quest" })).toBe(false);
            expect(isReady({ lastActionPerformed: "pop" })).toBe(true);
            expect(isReady({ canCollectCompetitionActive: false })).toBe(true);
            setTemp("autoLoop", "false");
            expect(isReady()).toBe(false);
        });
    });

    it("goes to the list first", async () => {
        expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, isDone: false });
        expect(readTargets()).toEqual(["/activities.html?tab=pop"]);
        expect(readTemp("PopToStart")).toBeNull();
    });

    describe("on the list", () => {
        it("claims one reward, closes its popup and loads the list again", async () => {
            showList([{ id: 1, status: "pending_reward", hasClaimButton: true }, { id: 2, status: "pending_reward", hasClaimButton: true }]);
            showReward();
            const { run, tracker } = loadPage();
            expect(await run()).toEqual({ isOk: true, isBusy: true, isDone: false });
            // The popup is looked for 250 ms after the answer.
            expect(clicks).toEqual(["claim 1 0", "close reward 250"]);
            expect(readTargets()).toEqual(["/activities.html?tab=pop"]);
            expect(readTemp("PopToStart")).toBeNull();
            expect(tracker.isPostInFlight()).toBe(false);
        });

        it("leaves the server four times the time of its answer, and goes on 1.5 s later", async () => {
            showList([{ id: 1, hasClaimButton: true }]);
            sendOnClick(`[pop_id="1"] button`, 3000);
            const { run, tracker } = loadPage();
            tracker.installAjaxTracker();
            await run();
            // Answered at 3000 + 250: a pause of 13000 ms. The popup takes another 250 ms.
            const log = Object.values({ ...sessionStorage }).join("\n");
            expect(log).toContain("server-settle pause 13000ms (claim 3250ms)");
            expect(log).toContain("GotoPage : /activities.html?tab=pop in 1500ms.");
            tracker._resetAjaxTrackerForTests();
        });

        it("does not claim while another request holds the lock", async () => {
            showList([{ id: 1, hasClaimButton: true }]);
            const { run, tracker } = loadPage();
            tracker.acquirePostMutex("other");
            expect(await run()).toEqual({ isOk: true, isBusy: true, isDone: false });
            expect(clicks).toEqual([]);
            expect(readTargets()).toEqual([]);
            expect(readTemp("autoLoop")).toBe("true");
        });

        it("stays on the page when the claim is not answered within 15 s", async () => {
            showList([{ id: 1, hasClaimButton: true }]);
            showReward();
            sendOnClick(`[pop_id="1"] button`, 20_000);
            const { run, tracker } = loadPage();
            tracker.installAjaxTracker();
            expect(await run()).toEqual({ isOk: true, isBusy: true, isDone: false });
            expect(clicks).toEqual(["claim 1 0"]);
            expect(readTargets()).toEqual([]);
            expect(readTemp("autoLoop")).toBe("true");
            expect(tracker.isPostInFlight()).toBe(false);
            tracker._resetAjaxTrackerForTests();
        });

        it("stays on the page when closing the popup is not answered within 15 s", async () => {
            showList([{ id: 1, hasClaimButton: true }]);
            showReward();
            sendOnClick("#rewards_popup button", 20_000);
            const { run, tracker } = loadPage();
            tracker.installAjaxTracker();
            expect(await run()).toEqual({ isOk: true, isBusy: true, isDone: false });
            expect(clicks).toEqual(["claim 1 0", "close reward 250"]);
            expect(readTargets()).toEqual([]);
            expect(readTemp("autoLoop")).toBe("true");
            expect(tracker.isPostInFlight()).toBe(false);
            tracker._resetAjaxTrackerForTests();
        });

        it("notes the places to start, those with a reward first, and goes to the first of the filter", async () => {
            setSetting("autoPowerPlacesIndexFilter", "1;2;3;4");
            setTemp("PopUnableToStart", "4");
            showList([
                { id: 1, status: "can_start" }, { id: 2, status: "in_progress" }, { id: 3, status: "pending_reward" },
                { id: 4, status: "can_start" }, { id: 5, status: "can_start" },
            ]);
            const { run, kick } = loadPage();
            expect(await run()).toEqual({ isOk: true, isBusy: true, isDone: false });
            expect(readTemp("PopToStart")).toBe("[3,1]");
            expect(readTemp("PopUnableToStart")).toBe("4");
            expect(readTemp("PopTargeted")).toBe("1");
            expect(readTemp("Totalpops")).toBe("5");
            expect(readTemp("currentlyAvailablePops")).toBe("1;2;3;4;5");
            expect(readTargets()).toEqual(["/activities.html?tab=pop&pop_id=1"]);
            expect(kick).toHaveBeenCalledTimes(1);
            expect(readSetting("autoPowerPlacesIndexFilter")).toBe("1;2;3;4");
        });

        it("leaves the next tick to the one it runs in", async () => {
            showList([{ id: 1, status: "can_start" }]);
            const { runInTick, kick } = loadPage();
            await runInTick();
            expect(readTargets()).toEqual(["/activities.html?tab=pop&pop_id=1"]);
            // The tick itself; it finds the switch and goes on by itself.
            expect(kick).toHaveBeenCalledTimes(1);
        });

        it.each([
            { inverted: "false", filter: "1;2;7", first: 1 },
            { inverted: "true", filter: "7;2;1", first: 7 },
        ])("with all places takes every place of the page, inverted: $inverted", async ({ inverted, filter, first }) => {
            setSetting("autoPowerPlacesAll", "true");
            setSetting("autoPowerPlacesInverted", inverted);
            showList([{ id: 1, status: "can_start" }, { id: 2, status: "can_start" }, { id: 7, status: "can_start" }]);
            await loadPage().run();
            expect(readSetting("autoPowerPlacesIndexFilter")).toBe(filter);
            expect(readTargets()).toEqual([`/activities.html?tab=pop&pop_id=${first}`]);
        });

        it("goes home and is done when there is nothing to start", async () => {
            setTemp("PopUnableToStart", "2");
            showList([{ id: 1, remaining: "2h 0m" }, { id: 2, status: "can_start" }]);
            expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, isDone: true });
            expect(readTargets()).toEqual(["/home.html"]);
            expect(readTemp("PopToStart")).toBeNull();
            expect(readTemp("PopUnableToStart")).toBeNull();
        });

        it("leaves out a place that the game has sent back from", async () => {
            showList([{ id: 2, status: "can_start" }, { id: 3, status: "can_start" }], "tab=pop&pop_id=2");
            await loadPage().run();
            expect(readTemp("PopUnableToStart")).toBe("2");
            expect(readTemp("PopToStart")).toBe("[3]");
        });

        describe("looks again", () => {
            const run = async (places: Place[]) => {
                showList(places);
                const page = loadPage();
                await page.run();
                return [page.readTimer("minPowerPlacesTime"), page.readTimer("maxPowerPlacesTime")];
            };

            it("in a minute when no place is running", async () => {
                expect(await run([{ id: 1 }])).toEqual([MINUTE, undefined]);
            });

            it("a minute after the first place ends", async () => {
                expect(await run([{ id: 1, remaining: "3h 0m" }, { id: 2, remaining: "2h 0m" }, { id: 3, remaining: "4h 0m" }]))
                    .toEqual([2 * HOUR + MINUTE, 4 * HOUR + 1]);
            });

            it("two minutes after the last place ends, when told to wait for it", async () => {
                setSetting("autoPowerPlacesWaitMax", "true");
                expect(await run([{ id: 1, remaining: "3h 0m" }, { id: 2, remaining: "2h 0m" }]))
                    .toEqual([3 * HOUR + 2 * MINUTE, 3 * HOUR + 1]);
            });

            it("in 20 minutes when the first place ends in more than 7 hours", async () => {
                setSetting("autoPowerPlacesWaitMax", "true");
                expect(await run([{ id: 1, remaining: "7h 1m" }])).toEqual([20 * MINUTE, 7 * HOUR + MINUTE + 1]);
            });

            it("without regard to places outside the filter or unable to start", async () => {
                setTemp("PopUnableToStart", "3");
                expect(await run([{ id: 1, remaining: "2h 0m" }, { id: 3, remaining: "1h 0m" }, { id: 4, remaining: "1h 0m" }]))
                    .toEqual([2 * HOUR + MINUTE, 2 * HOUR + 1]);
            });

            it("at once while a place can start", async () => {
                expect(await run([{ id: 1, remaining: "2h 0m" }, { id: 2, status: "can_start" }]))
                    .toEqual([undefined, 2 * HOUR + 1]);
            });
        });
    });

    describe("when the page of a place does not open", () => {
        beforeEach(() => {
            setTemp("PopToStart", "[2,3]");
            setTemp("PopTargeted", "2");
        });

        it.each([
            { back: "home", show: () => undefined },
            { back: "the list", show: () => { showList([{ id: 2, status: "can_start" }, { id: 3, status: "can_start" }], "tab=pop&pop_id=2"); } },
        ])("leaves it out and goes on with the next one, sent back to $back", async ({ show }) => {
            show();
            await loadPage().run();
            expect(readTemp("PopUnableToStart")).toBe("2");
            expect(readTemp("PopToStart")).toBe("[3]");
            expect(readTemp("PopTargeted")).toBe("3");
            expect(readTargets()).toEqual(["/activities.html?tab=pop&pop_id=3"]);
        });

        it("goes home and is done when it was the last one", async () => {
            setTemp("PopToStart", "[2]");
            expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, isDone: true });
            expect(readTemp("PopUnableToStart")).toBe("2");
            expect(readTemp("PopTargeted")).toBeNull();
            expect(readTargets()).toEqual(["/home.html"]);
        });

        it("keeps a place that this page load has asked for itself", async () => {
            sessionStorage.removeItem("HHAuto_Temp_PopTargeted");
            const { run } = loadPage();
            await run();
            // The page has not changed: the request was dropped or still waits.
            await run();
            expect(readTemp("PopUnableToStart")).toBeNull();
            expect(readTemp("PopToStart")).toBe("[2,3]");
        });

        it("does not hold an old request against a list built anew", async () => {
            sessionStorage.removeItem("HHAuto_Temp_PopToStart");
            showList([{ id: 2, status: "can_start" }]);
            await loadPage().run();
            expect(readTemp("PopUnableToStart")).toBeNull();
            expect(readTargets()).toEqual(["/activities.html?tab=pop&pop_id=2"]);
        });
    });

    it("forgets places to start that are no longer in the filter", async () => {
        setTemp("PopToStart", "[3,8]");
        await loadPage().run();
        expect(readTemp("PopToStart")).toBe("[3]");
        expect(readTargets()).toEqual(["/activities.html?tab=pop&pop_id=3"]);
    });

    describe("on the page of a place", () => {
        beforeEach(() => {
            setTemp("PopToStart", "[2]");
            setTemp("PopTargeted", "2");
        });

        it("has the game choose the girls, starts, goes home and is done", async () => {
            showPlace(2, TWO_GIRLS + ASSIGN + START);
            expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, isDone: true });
            expect(clicks).toEqual(["assign 0", "start 1500"]);
            expect(readTemp("PopTargeted")).toBeNull();
            expect(readTemp("PopToStart")).toBeNull();
            expect(readTemp("PopUnableToStart")).toBeNull();
            expect(readTargets()).toEqual(["/home.html"]);
        });

        it("goes on with the next place", async () => {
            setTemp("PopToStart", "[3,2]");
            showPlace(2, TWO_GIRLS + ASSIGN + START);
            expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, isDone: false });
            expect(clicks).toEqual(["assign 0", "start 1500"]);
            expect(readTemp("PopToStart")).toBe("[3]");
            expect(readTemp("PopTargeted")).toBe("3");
            expect(readTargets()).toEqual(["/activities.html?tab=pop&pop_id=3"]);
        });

        it("sends the only girl itself", async () => {
            showPlace(2, `<div class="grid_view"><div class="not_selected" girl="11" skill="600"></div></div>` + ASSIGN + START);
            await loadPage().run();
            expect(clicks).toEqual(["girl 11 0", "start 1200"]);
        });

        it("starts without the button that chooses the girls", async () => {
            showPlace(2, TWO_GIRLS + START);
            await loadPage().run();
            expect(clicks).toEqual(["start 0"]);
        });

        it("goes on when the start is not answered within 15 s", async () => {
            showPlace(2, TWO_GIRLS + START);
            sendOnClick("button[rel='pop_action']", 20_000);
            const { run, tracker } = loadPage();
            tracker.installAjaxTracker();
            expect(await run()).toEqual({ isOk: true, isBusy: true, isDone: true });
            expect(readTemp("PopUnableToStart")).toBeNull();
            expect(readTargets()).toEqual(["/home.html"]);
            tracker._resetAjaxTrackerForTests();
        });

        it.each([
            { name: "has no girls", body: `<div class="pop_right_part"><div class="no_girls_message"></div></div>${ASSIGN}${START}`, clicked: [] },
            { name: "has too few girls", body: `<div class="grid_view"><div class="pop_selected"></div></div>${ASSIGN}${START_DISABLED}`, clicked: ["assign 0"] },
        ])("skips a place that $name", async ({ body, clicked }) => {
            showPlace(2, body);
            expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, isDone: true });
            expect(clicks).toEqual(clicked);
            expect(readTemp("PopUnableToStart")).toBe("2");
            expect(readTemp("PopToStart")).toBeNull();
        });

        it("claims a reward that is still there, and looks at the list anew", async () => {
            setTemp("PopUnableToStart", "1");
            showPlace(2, `<button rel="pop_claim"></button>` + ASSIGN + START);
            expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, isDone: false });
            expect(clicks).toEqual(["claim 0"]);
            expect(readTemp("PopToStart")).toBeNull();
            expect(readTemp("PopUnableToStart")).toBeNull();
            expect(readTargets()).toEqual(["/activities.html?tab=pop"]);
        });

        it("claims such a reward and starts at once with all places", async () => {
            setSetting("autoPowerPlacesAll", "true");
            showPlace(2, `<button rel="pop_claim"></button>` + ASSIGN + START);
            await loadPage().run();
            expect(clicks).toEqual(["claim 0", "assign 200", "start 1700"]);
        });

        it.each(["display:none", "display: none"])("leaves a claim button that is hidden with %s", async (style) => {
            showPlace(2, `<button rel="pop_claim" style="${style}"></button>` + START);
            await loadPage().run();
            expect(clicks).toEqual(["start 0"]);
        });

        describe("with precision", () => {
            const showChoice = (remaining: string) => {
                showPlace(2, `<div class="acting-power-text">0/1.5k</div><div class="pop_remaining"><span>${remaining}</span></div>
                    <div class="grid_view"><div girl="11" skill="600"></div><div girl="12" skill="1500"></div><div girl="13" skill="2000"></div></div>`
                    + ASSIGN + START);
            };
            beforeEach(() => { setSetting("autoPowerPlacesPrecision", "true"); });

            it("chooses the girls itself and starts", async () => {
                showChoice("9h 30m");
                expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, isDone: true });
                // Girl 12 alone has the 1500 that are needed.
                expect(clicks).toEqual(["girl 12 0", "start 200"]);
                expect(readTemp("PopUnableToStart")).toBeNull();
            });

            it("skips a place that takes too long", async () => {
                showChoice("9h 31m");
                await loadPage().run();
                expect(clicks).toEqual(["girl 12 0"]);
                expect(readTemp("PopUnableToStart")).toBe("2");
                expect(readTemp("PopToStart")).toBeNull();
            });

            it("starts nothing when the page does not say how long it takes", async () => {
                showPlace(2, TWO_GIRLS + ASSIGN + START);
                await loadPage().run();
                expect(clicks).toEqual([]);
                expect(readTemp("PopUnableToStart")).toBeNull();
                expect(readTemp("PopToStart")).toBeNull();
            });
        });
    });
});
