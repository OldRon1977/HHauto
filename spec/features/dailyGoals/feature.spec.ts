import { MockHelper } from "../../testHelpers/MockHelpers";
import { pageGlobals } from "../../testHelpers/PageGlobals";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

// The goals are remembered once per page load, so each test loads the feature anew.
function loadPage() {
    jest.resetModules();
    const { dailyGoals } = require("../../../src/features/dailyGoals/feature") as typeof import("../../../src/features/dailyGoals/feature");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    return {
        dailyGoals,
        collect: () => dailyGoals.block.execute(),
        onPage: dailyGoals.onPage,
        addStyles: dailyGoals.addStyles,
        addMarks: dailyGoals.addMarks,
        ...timers,
    };
}

interface Chest {
    /** Undefined leaves the chest's container without data. */
    rewards?: { type: string }[];
    hasContainer?: boolean;
}

/** Shows the daily goals; a chest is claimable and carries its position as tier. */
function showDailyGoals(chests: Chest[], { timer = "5h", potions = 100 } = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "activities.html", "?tab=daily_goals");
    MockHelper.mockPage("daily_goals", `<div id="daily_goals">
        ${timer ? `<div class="daily-goals-timer"><span rel="expires">${timer}</span></div>` : ""}
        <div class="progress-section">
            <div class="potions-total"><div><p>${potions}</p></div></div>
            <div class="progress-bar-rewards-container">${chests.map((chest, i) => `
                <div class="progress-bar-reward">
                    ${chest.hasContainer === false ? "" : `<div class="progress-bar-rewards-container" id="chest${i + 1}"></div>`}
                    <button rel="claim" tier="${i + 1}"></button>
                </div>`).join("")}
            </div>
        </div></div>`);
    chests.forEach((chest, i) => {
        if (chest.rewards) $(`#chest${i + 1}`).data("rewards", chest.rewards);
    });
}

/** The tiers of the chests clicked, in order. */
function recordClicks(): string[] {
    const clicked: string[] = [];
    $("button[rel='claim']").on("click", function () {
        clicked.push(String(this.getAttribute("tier")));
    });
    return clicked;
}

const POTION = { type: "potion" };
const ORBS = { type: "orbs" };
const PANTHEON = { anchor: "/pantheon.html", progress_data: { current: 0, max: 5 } };
const CHAMPIONS = { anchor: "/champions-map.html", progress_data: { current: 1, max: 2 } };

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const storedGoals = () => JSON.parse(sessionStorage.getItem("HHAuto_Temp_dailyGoalsList") ?? "null");
const navigationTarget = () => JSON.parse(sessionStorage.getItem("HHAuto_Temp_LastPageCalled") ?? "null")?.page;

describe("dailyGoals", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    let addStyle: jest.SpyInstance;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        addStyle = jest.spyOn(globalThis as unknown as { GM_addStyle: () => void }, "GM_addStyle");
        localStorage.clear();
        sessionStorage.clear();
        setSetting("autoDailyGoalsCollect", "true");
        setSetting("autoDailyGoalsCollectablesList", JSON.stringify(["potion"]));
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete unsafeWindow.daily_goals_list;
        restoreLocation();
    });

    describe("block and timer row", () => {
        it("is ready when the timer has run out and collecting is switched on", () => {
            const { dailyGoals, setTimer } = loadPage();
            expect(dailyGoals.block.isReady()).toBe(true);
            setTimer("nextDailyGoalsCollectTime", 600);
            expect(dailyGoals.block.isReady()).toBe(false);
            setSetting("autoDailyGoalsCollect", "false");
            expect(loadPage().dailyGoals.block.isReady()).toBe(false);
        });

        it("shows the row only while collecting is switched on and a timer is set", () => {
            const { dailyGoals, setTimer } = loadPage();
            expect(dailyGoals.timerRow.isShown()).toBe(false);
            setTimer("nextDailyGoalsCollectTime", 600);
            expect(dailyGoals.timerRow.isShown()).toBe(true);
            setSetting("autoDailyGoalsCollect", "false");
            expect(dailyGoals.timerRow.isShown()).toBe(false);
        });
    });

    describe("collecting", () => {
        it("goes to the daily goals page first", () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
            MockHelper.mockPage("home");
            const { collect, getTimer } = loadPage();
            expect(collect()).toBe(true);
            expect(navigationTarget()).toBe("/activities.html?tab=daily_goals");
            expect(getTimer("nextDailyGoalsCollectTime")).toBe(-1);
        });

        it("claims the chests whose rewards are all on the list, one after the other", () => {
            showDailyGoals([{ rewards: [POTION] }, { rewards: [POTION, ORBS] }, { hasContainer: false }]);
            const clicked = recordClicks();
            const { collect, getTimer, getSecondsLeft } = loadPage();

            expect(collect()).toBe(true);
            expect(clicked).toEqual(["1"]);
            expect(sessionStorage.getItem("HHAuto_Temp_autoLoop")).toBe("false");
            jest.advanceTimersByTime(300);
            expect(clicked).toEqual(["1", "3"]);
            expect(getTimer("nextDailyGoalsCollectTime")).toBe(-1);
            jest.advanceTimersByTime(300);
            // 30 minutes.
            expect(getSecondsLeft("nextDailyGoalsCollectTime")).toBe(1800);
            expect(navigationTarget()).toBe("/home.html");
        });

        it("waits for the next goals when a reward is not on the list", () => {
            showDailyGoals([{ rewards: [ORBS] }]);
            const clicked = recordClicks();
            const { collect, getSecondsLeft } = loadPage();
            expect(collect()).toBe(false);
            expect(clicked).toEqual([]);
            // 5h = 18000, and 3600.
            expect(getSecondsLeft("nextDailyGoalsCollectTime")).toBe(21600);
            expect(navigationTarget()).toBe("/home.html");
        });

        it("claims every chest in the last two hours, whatever it holds", () => {
            showDailyGoals([{ rewards: [ORBS] }, {}], { timer: "2h" });
            const clicked = recordClicks();
            const { collect } = loadPage();
            expect(collect()).toBe(true);
            jest.advanceTimersByTime(300);
            expect(clicked).toEqual(["1", "2"]);
        });

        it("finishes the run without a chest while the potions are below 100", () => {
            showDailyGoals([], { potions: 99 });
            const { collect, getSecondsLeft } = loadPage();
            expect(collect()).toBe(true);
            expect(getSecondsLeft("nextDailyGoalsCollectTime")).toBe(1800);
            expect(navigationTarget()).toBe("/home.html");
        });

        it("waits for the next goals without a chest and 100 potions", () => {
            showDailyGoals([], { potions: 100 });
            const { collect, getSecondsLeft } = loadPage();
            expect(collect()).toBe(false);
            expect(getSecondsLeft("nextDailyGoalsCollectTime")).toBe(21600);
        });

        it("takes the longest collection delay when the page has no countdown", () => {
            showDailyGoals([], { timer: "" });
            const { collect, getSecondsLeft } = loadPage();
            expect(collect()).toBe(false);
            // 6h = 21600 and 60 for the missing countdown, then 3600.
            expect(getSecondsLeft("nextDailyGoalsCollectTime")).toBe(25260);
        });

        it("retries in an hour when a chest has no reward data", () => {
            showDailyGoals([{}]);
            const clicked = recordClicks();
            const { collect, getSecondsLeft } = loadPage();
            expect(collect()).toBe(false);
            expect(clicked).toEqual([]);
            expect(getSecondsLeft("nextDailyGoalsCollectTime")).toBe(3600);
            // No navigation follows that would start the loop again.
            expect(sessionStorage.getItem("HHAuto_Temp_autoLoop")).toBe("true");
            expect(navigationTarget()).toBeUndefined();
        });
    });

    describe("onPage", () => {
        const UNSUPPORTED = { anchor: "/some-other.html", progress_data: { current: 0, max: 5 } };
        const DONE = { anchor: "/pantheon.html", progress_data: { current: 5, max: 5 } };

        it("remembers the open goals the script supports", () => {
            showDailyGoals([]);
            pageGlobals.daily_goals_list = [PANTHEON, UNSUPPORTED, DONE, null, CHAMPIONS];
            loadPage().onPage();
            expect(storedGoals()).toEqual([PANTHEON, CHAMPIONS]);
        });

        // The three tabs share one page: the game changes between them without loading it anew.
        it.each(["missions", "contests"])("remembers the open goals on the tab %s too", (tab) => {
            MockHelper.mockDomain("www.hentaiheroes.com", "activities.html", `?tab=${tab}`);
            MockHelper.mockPage(tab);
            pageGlobals.daily_goals_list = [PANTHEON, DONE];
            loadPage().onPage();
            expect(storedGoals()).toEqual([PANTHEON]);
        });

        it("keeps the remembered goals when the page has no list", () => {
            sessionStorage.setItem("HHAuto_Temp_dailyGoalsList", JSON.stringify([PANTHEON]));
            showDailyGoals([]);
            loadPage().onPage();
            expect(storedGoals()).toEqual([PANTHEON]);
        });

        it("looks again until the page has a list", () => {
            showDailyGoals([]);
            const { onPage } = loadPage();
            onPage();
            pageGlobals.daily_goals_list = [PANTHEON];
            onPage();
            expect(storedGoals()).toEqual([PANTHEON]);
        });

        it("runs once per page load", () => {
            showDailyGoals([]);
            pageGlobals.daily_goals_list = [PANTHEON];
            const { onPage } = loadPage();
            onPage();
            pageGlobals.daily_goals_list = [CHAMPIONS];
            onPage();
            expect(storedGoals()).toEqual([PANTHEON]);
        });
    });

    describe("pantheon mark", () => {
        const showHome = () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
            MockHelper.mockPage("home", `<div id="worship_data"></div>`);
        };
        const marks = () => $("#worship_data .daily_goals_potion_icn.hhauto").length;

        beforeEach(() => {
            setSetting("autoDailyGoals", "true");
            sessionStorage.setItem("HHAuto_Temp_dailyGoalsList", JSON.stringify([PANTHEON]));
            showHome();
        });

        it("is put on the worship energy once", () => {
            const { addMarks } = loadPage();
            addMarks();
            addMarks();
            expect(marks()).toBe(1);
        });

        it("is not put there while the player has switched it off", () => {
            setSetting("autoDailyGoals", "false");
            loadPage().addMarks();
            expect(marks()).toBe(0);
        });
    });

    describe("styles", () => {
        const showAd = () => {
            showDailyGoals([]);
            $("#daily_goals").append(`<div id="ad_activities"></div>
                <div class="daily-goals-objectives-container height-for-ad height-with-ad"></div>`);
        };

        it("removes the room for an ad, and compacts the list only when chosen", () => {
            showAd();
            loadPage().addStyles();
            expect($(".daily-goals-objectives-container").attr("class")).toBe("daily-goals-objectives-container");
            expect(addStyle).not.toHaveBeenCalled();
            setSetting("compactDailyGoals", "true");
            loadPage().addStyles();
            expect(addStyle).toHaveBeenCalledTimes(8);
        });
    });
});
