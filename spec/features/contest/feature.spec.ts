import { MockHelper } from "../../testHelpers/MockHelpers";

const ENDED = `<div class="contest" id_contest="7"><div class="contest_header ended"><button rel="claim"></button></div></div>`;

// The timers are updated once per page load, so each test loads the feature anew.
function loadPage() {
    jest.resetModules();
    const { contest } = require("../../../src/features/contest/feature") as typeof import("../../../src/features/contest/feature");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    return { contest, ...timers };
}

function showContests(body: string) {
    MockHelper.mockDomain("www.hentaiheroes.com", "activities.html", "?tab=contests");
    MockHelper.mockPage("activities", `<div id="contests">${body}</div>`);
}

describe("contest", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2025-06-15T12:00:00.000Z"));
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem("HHAuto_Setting_autoContest", "true");
        localStorage.setItem("HHAuto_Setting_waitforContest", "true");
        localStorage.setItem("HHAuto_Setting_safeSecondsForContest", "120");
        unsafeWindow.contests_timer = { next_contest: 3600, duration: 86400, remaining_time: 3600 };
        showContests("");
    });

    afterEach(() => {
        jest.useRealTimers();
        delete unsafeWindow.contests_timer;
        restoreLocation();
    });

    describe("block", () => {
        it("is ready when the timer has run out, not before", () => {
            const { contest, setTimer } = loadPage();
            expect(contest.block.isReady()).toBe(true);
            setTimer("nextContestCollectTime", 600);
            expect(contest.block.isReady()).toBe(false);
        });

        it("is ready for a claim button on the page while the timer still runs", () => {
            showContests(ENDED);
            const { contest, setTimer } = loadPage();
            setTimer("nextContestCollectTime", 600);
            expect(contest.block.isReady()).toBe(true);
        });

        it("is not ready while the player has switched it off", () => {
            localStorage.setItem("HHAuto_Setting_autoContest", "false");
            expect(loadPage().contest.block.isReady()).toBe(false);
        });

        it("claims one contest per run and sets the timers after the last one", () => {
            showContests(ENDED + ENDED);
            const clicked = jest.fn();
            $("button[rel='claim']").on("click", clicked);
            const { contest, getTimer, getSecondsLeft } = loadPage();

            expect(contest.block.execute()).toBe(true);
            expect(clicked).toHaveBeenCalledTimes(1);
            expect($(".contest")).toHaveLength(1);
            expect(getTimer("nextContestCollectTime")).toBe(-1);

            expect(contest.block.execute()).toBe(false);
            expect(clicked).toHaveBeenCalledTimes(2);
            expect($(".contest")).toHaveLength(0);
            // 3600 until the next contest and 120 of safety time.
            expect(getSecondsLeft("nextContestCollectTime")).toBe(3720);
        });

        it("sets the timers after the last claim also when the tick has set them before", () => {
            showContests(ENDED);
            const { contest, getSecondsLeft } = loadPage();
            contest.onTick();
            contest.block.execute();
            // 3600 until the next contest and 120 of safety time.
            expect(getSecondsLeft("nextContestCollectTime")).toBe(3720);
            expect(contest.block.isReady()).toBe(false);
        });

        it("goes to the contests page first", () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
            MockHelper.mockPage("home");
            const { contest, getTimer } = loadPage();
            expect(contest.block.execute()).toBe(true);
            expect(getTimer("nextContestTime")).toBe(-1);
        });
    });

    describe("onTick", () => {
        it("is due once the next contest has begun, and only when the script waits for it", () => {
            const { contest, setTimer } = loadPage();
            expect(contest.isTickDue()).toBe(true);
            setTimer("nextContestTime", 10);
            expect(contest.isTickDue()).toBe(false);
            jest.advanceTimersByTime(11_000);
            expect(contest.isTickDue()).toBe(true);
            localStorage.setItem("HHAuto_Setting_waitforContest", "false");
            expect(contest.isTickDue()).toBe(false);
        });

        it("sets the timers once per page load, for the block as well", () => {
            const { contest, setTimers, getTimer, getSecondsLeft } = loadPage();
            expect(contest.onTick()).toBe(false);
            expect(getSecondsLeft("contestRemainingTime")).toBe(3600);

            setTimers({});
            expect(contest.onTick()).toBeUndefined();
            expect(contest.block.execute()).toBeUndefined();
            expect(getTimer("nextContestTime")).toBe(-1);
        });

        it("takes the page's countdowns before the data from the page load", () => {
            showContests(`
                <div class="contest"><div class="in_progress"><div class="contest_timer"><div class="text"><span>30m</span></div></div></div></div>
                <div class="next_contest"><div class="contest_timer"><span>1h 5m</span></div></div>`);
            const { contest, getSecondsLeft } = loadPage();
            contest.onTick();
            expect(getSecondsLeft("contestRemainingTime")).toBe(1800);
            // 3900 and 120 of safety time.
            expect(getSecondsLeft("nextContestTime")).toBe(4020);
        });

        it("looks again in about an hour on a page without contest data", () => {
            delete unsafeWindow.contests_timer;
            const { contest, getSecondsLeft } = loadPage();
            expect(contest.onTick()).toBe(false);
            expect(getSecondsLeft("nextContestTime")).toBe(4000);
        });
    });

    describe("onPage", () => {
        it("sets the timers when there are none, and leaves a running one alone", () => {
            const { contest, setTimers, setTimer, getSecondsLeft } = loadPage();
            setTimer("nextContestTime", 50);
            contest.onPage();
            expect(getSecondsLeft("nextContestTime")).toBe(50);
            setTimers({});
            contest.onPage();
            expect(getSecondsLeft("nextContestTime")).toBe(3720);
        });
    });

    describe("status panel", () => {
        it("shows the end and the next contest in red while the script waits, else in green", () => {
            const { contest, setTimer } = loadPage();
            setTimer("nextContestTime", 3600);
            setTimer("contestRemainingTime", 600);
            expect(contest.renderStatusRows().match(/color:LimeGreen/g)).toHaveLength(2);
            setTimer("contestRemainingTime", 60);
            expect(contest.renderStatusRows().match(/color:red/g)).toHaveLength(2);
        });

        it("shows neither when the script does not wait for contests", () => {
            localStorage.setItem("HHAuto_Setting_waitforContest", "false");
            expect(loadPage().contest.renderStatusRows()).toBe("");
        });

        it("shows the collect timer only while collecting is switched on", () => {
            const { contest } = loadPage();
            expect(contest.timerRow.isShown()).toBe(true);
            localStorage.setItem("HHAuto_Setting_autoContest", "false");
            expect(contest.timerRow.isShown()).toBe(false);
        });
    });

    it("adds the compact styles only when the player has chosen them", () => {
        const addStyle = jest.spyOn(globalThis as unknown as { GM_addStyle: () => void }, "GM_addStyle");
        const { contest } = loadPage();
        contest.addStyles();
        expect(addStyle).not.toHaveBeenCalled();
        localStorage.setItem("HHAuto_Setting_compactEndedContests", "true");
        contest.addStyles();
        expect(addStyle).toHaveBeenCalled();
        addStyle.mockRestore();
    });
});
