import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

// The page navigation can be scheduled once per page load, so each test loads the feature anew.
function loadPage() {
    jest.resetModules();
    const { missions } = require("../../../src/features/missions/feature") as typeof import("../../../src/features/missions/feature");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    return { run: () => missions.block.execute(), missions, ...timers };
}

interface PageMission {
    duration: number;
    remaining_time?: number | null;
    remaining_cost?: number | null;
    rewards?: string;
    buttons?: string;
    isBarHidden?: boolean;
}

const START = `<button rel="mission_start"></button>`;
const CLAIM = `<button rel="claim"></button>`;
const KOBANS = `<div class="slot slot_hard_currency"><span>11</span></div>`;

/** Shows the missions and returns the data object the game keeps for each. */
function showMissions(missions: PageMission[], rest = "") {
    MockHelper.mockDomain("www.hentaiheroes.com", "activities.html", "?tab=missions");
    MockHelper.mockPage("activities", `<div id="missions">${rest}${missions.map((mission, i) => `
        <div class="mission_object" id="mission${i}">
            ${mission.rewards ?? ""}
            <div class="finish_in_bar"${mission.isBarHidden ? ` style="display: none;"` : ""}></div>
            <div class="mission_button">${mission.buttons ?? ""}</div>
        </div>`).join("")}</div>`);
    return missions.map(({ duration, remaining_time = null, remaining_cost = 100 }, i) => {
        const data = { duration, remaining_time, remaining_cost };
        $(`#mission${i}`).data("d", data);
        return data;
    });
}

/** The ids of the missions whose buttons were clicked, in order. */
function recordClicks(): string[] {
    const clicked: string[] = [];
    $("button").on("click", function () {
        clicked.push(`${$(this).closest("[id]").attr("id")} ${$(this).attr("rel")}`);
    });
    return clicked;
}

const isNavigating = () => sessionStorage.getItem("HHAuto_Temp_autoLoop") === "false";
const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);

describe("missions", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        localStorage.clear();
        sessionStorage.clear();
        setSetting("autoMission", "true");
        setSetting("autoMissionCollect", "true");
        setSetting("waitforContest", "false");
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        restoreLocation();
    });

    it("goes to the missions page first", () => {
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        const { run, getTimer } = loadPage();
        expect(run()).toBe(true);
        expect(isNavigating()).toBe(true);
        expect(getTimer("nextMissionTime")).toBe(-1);
    });

    it("closes a reward popup before anything else", () => {
        showMissions([{ duration: 60, buttons: START }],
            `<div id="rewards_popup"><button class="blue_button_L" rel="ok"></button></div>`);
        const clicked = recordClicks();
        expect(loadPage().run()).toBe(true);
        expect(clicked).toEqual(["rewards_popup ok"]);
    });

    describe("starting", () => {
        it("starts the shortest mission and comes back when it ends", () => {
            showMissions([{ duration: 900, buttons: START }, { duration: 60, buttons: START }, { duration: 300, buttons: START }]);
            const clicked = recordClicks();
            const { run, getSecondsLeft } = loadPage();
            expect(run()).toBe(true);
            expect(clicked).toEqual(["mission1 mission_start"]);
            // 60 and at least 10 on top.
            expect(getSecondsLeft("nextMissionTime")).toBe(70);
        });

        it("starts the longest one when the player has chosen that", () => {
            setSetting("invertMissions", "true");
            showMissions([{ duration: 300, buttons: START }, { duration: 900, buttons: START }, { duration: 60, buttons: START }]);
            const clicked = recordClicks();
            loadPage().run();
            expect(clicked).toEqual(["mission1 mission_start"]);
        });

        it("starts the one with kobans first when the player has chosen that", () => {
            setSetting("autoMissionKFirst", "true");
            showMissions([{ duration: 60, buttons: START }, { duration: 900, buttons: START, rewards: KOBANS }]);
            const clicked = recordClicks();
            loadPage().run();
            expect(clicked).toEqual(["mission1 mission_start"]);
        });

        it("does not start a second one on the next run without a reload", () => {
            const [started] = showMissions([{ duration: 60, buttons: START }, { duration: 90, buttons: START }]);
            const clicked = recordClicks();
            const { run, clearTimer, getSecondsLeft } = loadPage();
            run();
            // The script notes the start in the game's data.
            expect(started.remaining_time).toBe(60);
            clearTimer("nextMissionTime");
            expect(run()).toBe(true);
            expect(clicked).toEqual(["mission0 mission_start"]);
            expect(getSecondsLeft("nextMissionTime")).toBe(70);
        });

        it("tries again soon when the mission has no start button", () => {
            showMissions([{ duration: 60 }]);
            const { run, getSecondsLeft } = loadPage();
            expect(run()).toBe(true);
            expect(getSecondsLeft("nextMissionTime")).toBe(15);
        });
    });

    describe("a running mission", () => {
        it("is waited for, nothing else is started", () => {
            showMissions([{ duration: 900, remaining_time: 500 }, { duration: 60, buttons: START }]);
            const clicked = recordClicks();
            const { run, getSecondsLeft } = loadPage();
            expect(run()).toBe(true);
            expect(clicked).toEqual([]);
            expect(getSecondsLeft("nextMissionTime")).toBe(510);
        });

        it("reloads the page when the mission has ended there but not in the data", () => {
            showMissions([{ duration: 900, remaining_time: 500, isBarHidden: true }, { duration: 60, buttons: START }]);
            const clicked = recordClicks();
            const { run, getSecondsLeft } = loadPage();
            expect(run()).toBe(true);
            expect(isNavigating()).toBe(true);
            expect(clicked).toEqual([]);
            expect(getSecondsLeft("nextMissionTime")).toBe(15);
        });
    });

    describe("collecting", () => {
        const ENDED = { duration: 60, remaining_time: -5, buttons: CLAIM };

        it("starts the next mission first and then claims one reward", () => {
            showMissions([ENDED, ENDED, { duration: 60, buttons: START }]);
            const clicked = recordClicks();
            const { run, getTimer } = loadPage();
            expect(run()).toBe(true);
            expect(clicked).toEqual(["mission2 mission_start", "mission0 claim"]);
            // Still due: the next run closes the popup and claims the next one.
            expect(getTimer("nextMissionTime")).toBe(-1);
        });

        it("claims nothing while the player has switched it off", () => {
            setSetting("autoMissionCollect", "false");
            showMissions([ENDED]);
            const clicked = recordClicks();
            loadPage().run();
            expect(clicked).toEqual([]);
        });

        it("claims nothing while the script waits for the next contest", () => {
            setSetting("waitforContest", "true");
            showMissions([ENDED]);
            const clicked = recordClicks();
            const { run, setTimer } = loadPage();
            setTimer("nextContestTime", 600);
            setTimer("contestRemainingTime", 10);
            run();
            expect(clicked).toEqual([]);
        });
    });

    describe("without missions left", () => {
        // An ended mission without a time left and without a price is over as well.
        const DONE = { duration: 60, remaining_cost: null };

        it("comes back when the page says new ones arrive", () => {
            showMissions([DONE], `<div class="after_gift"><div class="new-missions-timer"><span rel="expires">1h 5m</span></div></div>`);
            const { run, getSecondsLeft } = loadPage();
            expect(run()).toBe(false);
            // 3900 and at least 1 on top.
            expect(getSecondsLeft("nextMissionTime")).toBe(3901);
        });

        it("looks again in ten minutes when the page does not say", () => {
            showMissions([]);
            const { run, getSecondsLeft } = loadPage();
            expect(run()).toBe(false);
            expect(getSecondsLeft("nextMissionTime")).toBe(600);
        });

        it("collects the gift", () => {
            showMissions([], `<div class="end_gift" id="gift"><button rel="claim_gift"></button></div>`);
            const clicked = recordClicks();
            expect(loadPage().run()).toBe(false);
            expect(clicked).toEqual(["gift claim_gift"]);
        });

        it("reloads the page for a gift without a button", () => {
            showMissions([], `<div class="end_gift"></div>`);
            const { run, getTimer } = loadPage();
            expect(run()).toBe(true);
            expect(isNavigating()).toBe(true);
            expect(getTimer("nextMissionTime")).toBe(-1);
        });
    });

    it("waits a quarter of an hour when a mission cannot be read, and uses those before it", () => {
        showMissions([{ duration: 60, buttons: START }, { duration: 30, buttons: START }]);
        $("#mission1").removeData("d");
        const clicked = recordClicks();
        const { run, getSecondsLeft } = loadPage();
        expect(run()).toBe(true);
        expect(clicked).toEqual(["mission0 mission_start"]);
        expect(getSecondsLeft("nextMissionTime")).toBe(900);
    });

    describe("the manifest", () => {
        const originalAddStyle = (global as any).GM_addStyle;
        afterEach(() => { (global as any).GM_addStyle = originalAddStyle; });

        it("is ready once the timer has run out", () => {
            showMissions([]);
            const { missions } = loadPage();
            expect(missions.block.isReady()).toBe(true);
        });

        it("is not ready while the timer runs", () => {
            showMissions([]);
            const { missions, setTimer } = loadPage();
            setTimer("nextMissionTime", 600);
            expect(missions.block.isReady()).toBe(false);
        });

        it("is not ready while switched off", () => {
            setSetting("autoMission", "false");
            showMissions([]);
            expect(loadPage().missions.block.isReady()).toBe(false);
        });

        it("shows its timer row only while switched on", () => {
            showMissions([]);
            const { missions } = loadPage();
            expect(missions.timerRow.isShown()).toBe(true);
            setSetting("autoMission", "false");
            expect(missions.timerRow.isShown()).toBe(false);
        });

        const AD = `<div id="ad_activities"></div><div class="missions_wrap height-for-ad height-with-ad"></div>`;

        it("adds no styles without the setting, but removes the ad classes", () => {
            const addStyle = jest.fn();
            (global as any).GM_addStyle = addStyle;
            showMissions([], AD);
            loadPage().missions.addStyles();
            expect(addStyle).not.toHaveBeenCalled();
            expect($(".missions_wrap").attr("class")).toBe("missions_wrap");
        });

        it("adds the compact styles with the setting", () => {
            const addStyle = jest.fn();
            (global as any).GM_addStyle = addStyle;
            setSetting("compactMissions", "true");
            showMissions([]);
            loadPage().missions.addStyles();
            expect(addStyle).toHaveBeenCalled();
        });
    });
});
