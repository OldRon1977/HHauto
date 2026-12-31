import type { AutoLoopContext } from "../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../testHelpers/MockHelpers";
import { GREEN, leaveArena, ORANGE, RED, showArena } from "../testHelpers/SeasonArena";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "season_arena",
        ...changes,
    };
}

// What the script does once per page load is remembered in its modules, so each test loads it anew.
// The arena is used by the season block, by the season target and by the preview on the page.
function loadPage() {
    jest.resetModules();
    require("../../src/app/stateSetup");
    const { pipeline } = require("../../src/app/pipeline") as typeof import("../../src/app/pipeline");
    const { handlePageSpecific } = require("../../src/app/pageHandlers") as typeof import("../../src/app/pageHandlers");
    const { seasonTarget } = require("../../src/features/seasonTarget/feature") as typeof import("../../src/features/seasonTarget/feature");
    const timers = require("../../src/core/timers/timers") as typeof import("../../src/core/timers/timers");
    /** Runs something that pauses between the opponents. */
    const settle = async <T>(work: Promise<T>) => {
        await jest.advanceTimersByTimeAsync(200);
        return work;
    };
    return {
        showPreview: () => settle(handlePageSpecific(makeContext())),
        fight: () => settle(pipeline.find(({ name }) => name === "handleSeason")!.steps[0].fn(makeContext())),
        tickTarget: () => settle(seasonTarget.takeover.tick(makeContext(), id => id)),
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const isLoopHeld = () => readTemp("autoLoop") === "false";
const readTarget = () => JSON.parse(readTemp("seasonTarget") ?? "null");
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
/** The address of a link the script follows; only the log has it. */
const readFollowedLink = () => /safeNavigateHref: (\S+) in/.exec(readLog())?.[1];

const pageData = unsafeWindow as unknown as Record<string, unknown>;

const card = (id: number) => $(`[data-opponent=${id}]`);
const readScore = (id: number) => card(id).find(".matchRatingNew").text();
const readChosen = () => $("#powerLevelScouterChosen").closest("[data-opponent]").attr("data-opponent");

function setKobans(amount: number) {
    (unsafeWindow.shared!.Hero as unknown as Record<string, unknown>).currencies = { hard_currency: amount };
}

/** Records what is sent to the game, which answers with the kobans left. */
function recordRequests() {
    const requests: unknown[] = [];
    unsafeWindow.shared!.general = {
        hh_ajax: (...args: unknown[]) => {
            requests.push(args[0]);
            (args[1] as (data: unknown) => void)({ hard_currency: 7 });
        },
    };
    const update = jest.fn();
    (unsafeWindow.shared!.Hero as unknown as Record<string, unknown>).update = update;
    return { requests, update };
}

/** The game refuses what is sent: no callback runs, at most its error popup comes up. */
function refuseRequests(hasPopup: boolean) {
    const requests: unknown[] = [];
    unsafeWindow.shared!.general = {
        hh_ajax: (...args: unknown[]) => {
            requests.push(args[0]);
            if (hasPopup) $("body").append(`<div id="simple_text_popup"></div>`);
        },
    };
    return requests;
}

const PAY = { namespace: "h\\Season", class: "Arena", action: "arena_reload" };

function startTarget() {
    sessionStorage.setItem("HHAuto_Temp_seasonTarget", JSON.stringify(
        { mode: "wins", target: 5, buyKisses: false, wins: 0, fights: 0, since: NOW }));
}

const HALF_AN_HOUR = 30 * 60;

describe("the season arena", () => {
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
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem("HHAuto_Temp_autoLoop", "true");
        setSetting("autoSeason", "true");
        setSetting("showCalculatePower", "true");
        setSetting("seasonDisplayPowerCalc", "true");
        setSetting("autoSeasonSkipLowMojo", "false");
        setSetting("kobanBank", "1000");
        MockHelper.mockHeroLevel(100);
        MockHelper.mockEnergiesKiss(5, 10);
        MockHelper.mockBoosterInventory();
        setKobans(0);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        leaveArena();
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("the preview", () => {
        it("puts the chance to win in the place of the button's text", async () => {
            showArena([{ ego: RED, mojo: 30 }, { ego: ORANGE, mojo: 20 }, { ego: GREEN, mojo: 10 }]);
            await loadPage().showPreview();

            expect([1000, 1001, 1002].map(readScore)).toEqual(["0.00%", "60.00%", "100.00%"]);
            expect([1000, 1001, 1002].map(id => card(id).find(".matchRatingNew").attr("class")))
                .toEqual(["matchRatingNew minus", "matchRatingNew close", "matchRatingNew plus"]);
            expect(card(1000).find("a").text()).toBe("0.00%");
            expect($(".kiss_icon_s").length).toBe(0);
        });

        it("marks the opponent the season would fight, and none of the others", async () => {
            showArena([{ ego: RED, mojo: 30 }, { ego: ORANGE, mojo: 20 }, { ego: GREEN, mojo: 10 }]);
            await loadPage().showPreview();

            expect(readChosen()).toBe("1002");
            expect($("[id=powerLevelScouterChosen]").length).toBe(1);
            expect([1000, 1001, 1002].map(id => card(id).find("[id=powerLevelScouterNonChosen]").length)).toEqual([1, 1, 0]);
            expect(readFollowedLink()).toBeUndefined();
        });

        it("is left out when the player does not want it", async () => {
            setSetting("seasonDisplayPowerCalc", "false");
            showArena([{ ego: RED, mojo: 30 }, { ego: ORANGE, mojo: 20 }, { ego: GREEN, mojo: 10 }]);
            await loadPage().showPreview();
            expect($(".matchRatingNew").length).toBe(0);
        });

        it("does not draw the scores a second time for the fight after it", async () => {
            showArena([{ ego: RED, mojo: 30 }, { ego: ORANGE, mojo: 20 }, { ego: GREEN, mojo: 10 }]);
            const { showPreview, fight } = loadPage();
            await showPreview();
            await fight();
            expect($(".matchRatingNew").length).toBe(3);
        });
    });

    describe("the season block", () => {
        it("follows the link of the chosen opponent, preview or not", async () => {
            setSetting("seasonDisplayPowerCalc", "false");
            showArena([{ ego: ORANGE, mojo: 30 }, { ego: GREEN, mojo: 10 }, { ego: GREEN, mojo: 20 }]);
            await loadPage().fight();
            expect(readFollowedLink()).toBe("/season-battle.html?id_opponent=1002");
        });

        it("waits half an hour when the game shows fewer than three opponents", async () => {
            showArena([{ ego: GREEN, mojo: 10 }, { ego: GREEN, mojo: 20 }]);
            const { fight, getSecondsLeft } = loadPage();
            await fight();
            expect(readFollowedLink()).toBeUndefined();
            // A second has passed until the log was stored.
            expect(getSecondsLeft("nextSeasonTime")).toBeGreaterThanOrEqual(HALF_AN_HOUR - 2);
        });

        it("waits half an hour when an opponent cannot be read", async () => {
            showArena([{ ego: GREEN, mojo: 10 }, { ego: GREEN, mojo: 20 }, { ego: GREEN, mojo: 30 }]);
            (pageData.opponents as { player: unknown }[])[1].player = {};
            const { fight, getSecondsLeft } = loadPage();
            await fight();
            expect(readFollowedLink()).toBeUndefined();
            expect(getSecondsLeft("nextSeasonTime")).toBeGreaterThanOrEqual(HALF_AN_HOUR - 2);
        });
    });

    describe("three reds", () => {
        const THREE_REDS = [{ ego: RED, mojo: 10 }, { ego: RED, mojo: 30 }, { ego: RED, mojo: 20 }];

        beforeEach(() => {
            setSetting("spendKobans0", "true");
            setSetting("autoSeasonPassReds", "true");
        });

        it("are paid away with the loop held, 800 ms later", async () => {
            showArena(THREE_REDS);
            // Exactly the reserve of 1000 and the price of 24.
            setKobans(1024);
            const { requests, update } = recordRequests();
            await loadPage().fight();

            expect(isLoopHeld()).toBe(true);
            expect(requests).toEqual([]);
            await jest.advanceTimersByTimeAsync(800);
            expect(requests).toEqual([PAY]);
            expect(update).toHaveBeenCalledWith("hard_currency", 7, false);
            expect(readFollowedLink()).toBeUndefined();
            expect(readChosen()).toBeUndefined();
        });

        it.each([
            ["the kobans would go below the reserve", () => setKobans(1023)],
            ["the player has not switched it on", () => setSetting("autoSeasonPassReds", "false")],
            ["no kobans may be spent at all", () => setSetting("spendKobans0", "false")],
        ])("are fought when %s", async (_reason, prepare) => {
            showArena(THREE_REDS);
            setKobans(1024);
            const { requests } = recordRequests();
            prepare();
            await loadPage().fight();
            await jest.advanceTimersByTimeAsync(2000);
            expect(requests).toEqual([]);
            // The most mojo.
            expect(readFollowedLink()).toBe("/season-battle.html?id_opponent=1001");
        });

        it("cost 12 kobans when the button names no price", async () => {
            showArena(THREE_REDS, { refreshButton: "" });
            setKobans(1012);
            const { requests } = recordRequests();
            await loadPage().fight();
            await jest.advanceTimersByTimeAsync(800);
            expect(requests).toEqual([PAY]);
        });

        it("may cost the last kobans when the field of the reserve was emptied", async () => {
            showArena(THREE_REDS);
            setSetting("kobanBank", "");
            setKobans(24);
            const { requests } = recordRequests();
            await loadPage().fight();
            await jest.advanceTimersByTimeAsync(800);
            expect(requests).toEqual([PAY]);
        });

        it("are paid away for a season target as well", async () => {
            startTarget();
            showArena(THREE_REDS);
            setKobans(1024);
            const { requests } = recordRequests();
            await loadPage().tickTarget();
            expect(isLoopHeld()).toBe(true);
            await jest.advanceTimersByTimeAsync(800);
            expect(requests).toEqual([PAY]);
        });

        describe("when the game refuses new ones", () => {
            beforeEach(() => {
                showArena(THREE_REDS);
                setKobans(1024);
            });

            it.each([
                ["with its error popup", true, 200],
                ["without an answer in 20 s", false, 20_000],
            ])("%s, the arena is reloaded and the season waits half an hour", async (_way, hasPopup, delay) => {
                const requests = refuseRequests(hasPopup);
                const { fight, getSecondsLeft } = loadPage();
                await fight();
                await jest.advanceTimersByTimeAsync(800 + delay);
                expect(requests).toEqual([PAY]);
                expect(getSecondsLeft("nextSeasonTime")).toBeGreaterThanOrEqual(HALF_AN_HOUR - 2);
                expect(readLog()).toContain("safeReload: scheduled in 300ms");
            });

            it("a season target ends and the arena is reloaded", async () => {
                startTarget();
                refuseRequests(true);
                await loadPage().tickTarget();
                await jest.advanceTimersByTimeAsync(1000);
                expect(readTarget().ended.reason).toBe("noOpponent");
                expect(readLog()).toContain("safeReload: scheduled in 300ms");
            });
        });
    });

    describe("a season target", () => {
        beforeEach(startTarget);

        it("fights the most certain win, then the most mojo, whatever the season settings say", async () => {
            // Low points would take 1001 here.
            setSetting("autoSeasonPreferLowMojo", "true");
            showArena([{ ego: ORANGE, mojo: 30 }, { ego: GREEN, mojo: 10 }, { ego: GREEN, mojo: 20 }]);
            await loadPage().tickTarget();
            expect(readChosen()).toBe("1002");
            expect(readTarget().pending).toMatchObject({ opponentId: "1002", mojoBefore: 500, kissBefore: 5 });
            expect(readFollowedLink()).toBe("/season-battle.html?id_opponent=1002");
        });

        it("ends when the game shows fewer than three opponents", async () => {
            showArena([{ ego: GREEN, mojo: 10 }]);
            await loadPage().tickTarget();
            expect(readTarget().ended.reason).toBe("noOpponent");
        });
    });
});
