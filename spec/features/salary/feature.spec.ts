import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const TIMER = "nextSalaryTime";

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "home",
        ...changes,
    };
}

// The block is asked the way the scheduler asks it, through the pipeline.
function loadPage() {
    jest.resetModules();
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handleSalary")!;
    /** Starts a run without waiting for its end. */
    const start = () => {
        const context = makeContext();
        return block.steps[0].fn(context).then(({ ok }) => ({ isBusy: context.busy, isOk: ok }));
    };
    return {
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        start,
        run: async () => {
            const running = start();
            await jest.advanceTimersByTimeAsync(1000);
            return running;
        },
        /** The row of the status panel, null when there is none. */
        renderRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").filter((_i, row) => $(row).text().startsWith("Salary"))[0] ?? null;
        },
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const pageData = unsafeWindow as unknown as Record<string, unknown>;
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};

/** The home page with the button that collects the salary of all girls. */
function showHome(salary: unknown, attributes = `class="blue_button_L"`) {
    MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
    MockHelper.mockPage("home", `<div id="collect_all_container"><button id="collect_all" ${attributes}></button></div>`);
    pageData.salary_collect = salary;
    const onClick = jest.fn();
    $("#collect_all").on("click", onClick);
    return onClick;
}

describe("salary", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        setSetting("autoSalary", "true");
        setSetting("showInfo", "true");
        setSetting("paranoia", "false");
        MockHelper.mockHeroLevel(1);
        MockHelper.mockBoosterInventory();
        showHome(50000);
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        delete unsafeWindow.shared;
        delete pageData.salary_collect;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("is ready", () => {
        it("on the home page without a timer, also while a contest is waited for", () => {
            const { isReady } = loadPage();
            expect(isReady()).toBe(true);
            expect(isReady({ canCollectCompetitionActive: false })).toBe(true);
        });

        it("not while switched off", () => {
            setSetting("autoSalary", "false");
            expect(loadPage().isReady()).toBe(false);
        });

        it("not on another page", () => {
            expect(loadPage().isReady({ currentPage: "shop" })).toBe(false);
        });

        it("not while the timer runs", () => {
            const { isReady, setTimer } = loadPage();
            setTimer(TIMER, 60);
            expect(isReady()).toBe(false);
        });

        it("not while the loop is off, busy or another feature is acting", () => {
            const { isReady } = loadPage();
            expect(isReady({ busy: true })).toBe(false);
            expect(isReady({ lastActionPerformed: "season" })).toBe(false);
            expect(isReady({ lastActionPerformed: "salary" })).toBe(true);
            setTemp("autoLoop", "false");
            expect(isReady()).toBe(false);
        });

        it("in paranoia mode only while the script may act", () => {
            setSetting("paranoia", "true");
            const { isReady, setTimer } = loadPage();
            expect(isReady()).toBe(false);
            setTimer("paranoiaSwitch", 600);
            expect(isReady()).toBe(true);
        });
    });

    describe("collecting", () => {
        it("clicks at once and sets the timer after a pause", async () => {
            const onClick = showHome(50000);
            const { start, getTimer, getSecondsLeft } = loadPage();

            const running = start();
            expect(onClick).toHaveBeenCalledTimes(1);
            await jest.advanceTimersByTimeAsync(199);
            expect(getTimer(TIMER)).toBe(-1);
            await jest.advanceTimersByTimeAsync(1);

            expect(getSecondsLeft(TIMER)).toBe(60);
            expect(await running).toEqual({ isBusy: false, isOk: true });
        });

        it("knows the round button, too", async () => {
            const onClick = showHome(50000, `class="round_blue_button"`);
            await loadPage().run();
            expect(onClick).toHaveBeenCalledTimes(1);
        });

        it.each([
            // stored minimum, salary, clicks
            [null, 20000, 0],
            [null, 20001, 1],
            ["", 20000, 0],
            ["", 20001, 1],
            ["300", 300, 0],
            ["300", 301, 1],
            ["0", 0, 0],
            ["0", 1, 1],
            // Unreadable, from an imported settings file for example.
            ["NaN", 50000, 0],
        ])("with the minimum %p and a salary of %p clicks %p times", async (minimum, salary, clicks) => {
            if (minimum !== null) setSetting("autoSalaryMinSalary", minimum);
            const onClick = showHome(salary);
            await loadPage().run();
            expect(onClick).toHaveBeenCalledTimes(clicks);
        });

        it("collects when the salary is not a number, but not when the game names none", async () => {
            const onUnreadable = showHome("many");
            await loadPage().run();
            expect(onUnreadable).toHaveBeenCalledTimes(1);

            const onMissing = showHome(undefined);
            await loadPage().run();
            expect(onMissing).not.toHaveBeenCalled();
        });
    });

    describe("on a page that stays open", () => {
        const girl = (payIn: number, salary: number) => ({ gData: { pay_in: payIn, salary } });
        const showGirls = (...girls: Array<ReturnType<typeof girl>>) => {
            pageData.shared = { ...(pageData.shared as object), GirlSalaryManager: { girlsMap: { ...girls } } };
        };

        it("collects as soon as enough girls are due", async () => {
            const onClick = showHome(15000);
            const next = girl(90, 6000);
            showGirls(girl(0, 10000), girl(-5, 5000), next, girl(900, 80000));
            const { run } = loadPage();
            await run();
            expect(onClick).not.toHaveBeenCalled();

            next.gData.pay_in = 0;
            await run();
            expect(onClick).toHaveBeenCalledTimes(1);
        });

        it("goes by the sum of the page while the game has no girls", async () => {
            const onClick = showHome(50000);
            showGirls();
            await loadPage().run();
            expect(onClick).toHaveBeenCalledTimes(1);
        });
    });

    describe("comes back in a minute without a click", () => {
        async function expectNoClick(onClick: jest.Mock) {
            const { start, getSecondsLeft } = loadPage();
            expect(await start()).toEqual({ isBusy: false, isOk: true });
            expect(onClick).not.toHaveBeenCalled();
            expect(getSecondsLeft(TIMER)).toBe(60);
        }

        it("when the button is disabled", () => expectNoClick(showHome(50000, `class="blue_button_L" disabled`)));

        it("when the button is hidden", () =>
            expectNoClick(showHome(50000, `class="blue_button_L" style="display: none;"`)));

        it("when there is too little", async () => {
            await expectNoClick(showHome(100));
            expect(readLog()).toContain("Not enough salary to collect, wait");
        });

        it("when the button has an unknown color", async () => {
            await expectNoClick(showHome(50000, `class="orange_button_L"`));
            expect(readLog()).toContain("Unknown salary button color : orange_button_L");
        });
    });

    it("comes back in a minute when the click fails", async () => {
        showHome(50000).mockImplementation(() => { throw new Error("broken"); });
        const { start, getSecondsLeft } = loadPage();
        expect(await start()).toEqual({ isBusy: false, isOk: true });
        expect(getSecondsLeft(TIMER)).toBe(60);
        expect(readLog()).toContain("Could not collect salary");
    });

    describe("the status row", () => {
        it("shows the timer", () => {
            const { renderRow, setTimer } = loadPage();
            setTimer(TIMER, 60);
            expect($(".pInfoValue", renderRow()!).text()).toBe("01:00");
        });

        it("is there without a timer, but not while switched off", () => {
            const { renderRow } = loadPage();
            expect($(".pInfoValue", renderRow()!).text()).toBe("No timer");
            setSetting("autoSalary", "false");
            expect(renderRow()).toBeNull();
        });
    });
});
