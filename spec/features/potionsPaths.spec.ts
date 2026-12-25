import { MockHelper } from "../testHelpers/MockHelpers";

const PATHS = [
    {
        id: "pathOfValor",
        page: "path-of-valor",
        container: "pov_tab_container",
        remaining: "PoVRemainingTime",
        collect: "nextPoVCollectTime",
        collectAll: "nextPoVCollectAllTime",
        collectSetting: "HHAuto_Setting_autoPoVCollect",
        collectAllSetting: "HHAuto_Setting_autoPoVCollectAll",
    },
    {
        id: "pathOfGlory",
        page: "path-of-glory",
        container: "pog_tab_container",
        remaining: "PoGRemainingTime",
        collect: "nextPoGCollectTime",
        collectAll: "nextPoGCollectAllTime",
        collectSetting: "HHAuto_Setting_autoPoGCollect",
        collectAllSetting: "HHAuto_Setting_autoPoGCollectAll",
    },
] as const;

describe.each(PATHS)("$id", (path) => {
    const restoreLocation = MockHelper.snapshotLocation();

    // The end of the path is remembered per page load, so each test loads the feature anew.
    function loadPage() {
        jest.resetModules();
        require("../../src/config/HHStoredVars");
        const module = require(`../../src/features/${path.id}/feature`);
        const feature = module[path.id] as typeof import("../../src/features/pathOfValor/feature").pathOfValor;
        const timers = require("../../src/core/timers/timers") as typeof import("../../src/core/timers/timers");
        return { feature, ...timers };
    }

    const showPath = (timeToEnd: string) => MockHelper.mockPage(path.page,
        `<div id="${path.container}"><div class="potions-paths-first-row"><div class="potions-paths-timer">`
        + `<span rel="expires">${timeToEnd}</span></div></div></div>`);

    const switches = (collect: boolean, collectAll: boolean) => {
        localStorage.setItem(path.collectSetting, String(collect));
        localStorage.setItem(path.collectAllSetting, String(collectAll));
    };

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2025-06-15T12:00:00.000Z"));
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem("HHAuto_Setting_waitforContest", "true");
        localStorage.setItem("HHAuto_Setting_safeSecondsForContest", "120");
        localStorage.setItem("HHAuto_Setting_collectAllTimer", "12");
        MockHelper.mockDomain("www.hentaiheroes.com", `${path.page}.html`);
        MockHelper.mockHeroLevel(100);
        MockHelper.mockPage(path.page);
    });

    afterEach(() => {
        jest.useRealTimers();
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("isReady", () => {
        it("needs the collect switch and a timer that has run out", () => {
            switches(true, false);
            const { feature, setTimer } = loadPage();
            expect(feature.block.isReady()).toBe(true);
            setTimer(path.collect, 600);
            expect(feature.block.isReady()).toBe(false);
        });

        it("is not ready with both switches off", () => {
            switches(false, false);
            expect(loadPage().feature.block.isReady()).toBe(false);
        });

        it("makes collecting wait for the next contest, but not collect all", () => {
            switches(true, false);
            const { feature, setTimer } = loadPage();
            // 60 s left of the contest, inside the 120 s of safety time.
            setTimer("contestRemainingTime", 60);
            setTimer("nextContestTime", 600);
            expect(feature.block.isReady()).toBe(false);
            switches(true, true);
            expect(feature.block.isReady()).toBe(true);
        });

        it("opens collect all for an unknown end and inside the final window only", () => {
            switches(false, true);
            const { feature, setTimer } = loadPage();
            expect(feature.block.isReady()).toBe(true);
            // 36 h, the window is 12 h.
            setTimer(path.remaining, 129600);
            expect(feature.block.isReady()).toBe(false);
            setTimer(path.remaining, 3600);
            expect(feature.block.isReady()).toBe(true);
        });
    });

    describe("rememberEndOnce", () => {
        beforeEach(() => switches(false, false));

        it("leaves a collect run reading the end while the page handler has not", () => {
            showPath("2h 30m");
            const { feature, clearTimer, getSecondsLeft } = loadPage();
            feature.block.execute();
            expect(getSecondsLeft(path.remaining)).toBe(9000);

            clearTimer(path.remaining);
            showPath("1h");
            feature.block.execute();
            expect(getSecondsLeft(path.remaining)).toBe(3600);

            clearTimer(path.remaining);
            showPath("2h");
            feature.onPage();
            expect(getSecondsLeft(path.remaining)).toBe(7200);
        });

        it("reads the end once, and a collect run does not read it again", () => {
            showPath("2h 30m");
            const { feature, clearTimer, getSecondsLeft, getTimer } = loadPage();
            feature.onPage();
            expect(getSecondsLeft(path.remaining)).toBe(9000);

            clearTimer(path.remaining);
            showPath("1h");
            feature.block.execute();
            feature.onPage();
            expect(getTimer(path.remaining)).toBe(-1);
        });
    });

    describe("timerRow", () => {
        it("is shown for collect all with its timer while the path runs", () => {
            switches(false, true);
            const { feature, setTimer } = loadPage();
            expect(feature.timerRow.isShown()).toBe(false);
            setTimer(path.collectAll, 3600);
            expect(feature.timerRow.isShown()).toBe(true);
            setTimer(path.remaining, -10);
            expect(feature.timerRow.isShown()).toBe(false);
            setTimer(path.remaining, 3600);
            expect(feature.timerRow.isShown()).toBe(true);
            switches(false, false);
            expect(feature.timerRow.isShown()).toBe(false);
        });
    });
});
