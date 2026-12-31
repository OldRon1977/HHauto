import { MockHelper } from "../testHelpers/MockHelpers";
import { storeSpendingPlan } from "../testHelpers/SpendingPlan";

const NOON = new Date(2025, 5, 15, 12).getTime();
const INTERVAL_KEY = "HHAuto_Temp_autoLoopTimeMili";

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readSetting = (name: string) => localStorage.getItem(`HHAuto_Setting_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};

/** Loads the script anew, with the block scheduler replaced: which block runs is not decided here. */
function loadPage() {
    jest.resetModules();
    require("../../src/app/stateSetup");
    const { autoLoop } = require("../../src/app/autoLoop") as typeof import("../../src/app/autoLoop");
    const { setAutoLoopKick } = require("../../src/core/scheduler/autoLoopKick") as typeof import("../../src/core/scheduler/autoLoopKick");
    // As index.ts does it: the loop schedules its next tick through this.
    setAutoLoopKick(autoLoop);
    const { getBlockScheduler } = require("../../src/app/schedulerSetup") as typeof import("../../src/app/schedulerSetup");
    const { acquirePostMutex } = require("../../src/game/ajaxTracker") as typeof import("../../src/game/ajaxTracker");
    const { holdAutoLoop } = require("../../src/core/scheduler/autoLoopHold") as typeof import("../../src/core/scheduler/autoLoopHold");
    const { setTimer, getTimer } = require("../../src/core/timers/timers") as typeof import("../../src/core/timers/timers");
    const { readDueEvents } = require("../../src/mechanics/dueEvents") as typeof import("../../src/mechanics/dueEvents");
    const { registerEventKinds } = require("../../src/app/eventKinds") as typeof import("../../src/app/eventKinds");
    const runBlocks = jest.spyOn(getBlockScheduler(), "tick").mockResolvedValue();
    registerEventKinds();
    return { tick: autoLoop, runBlocks, readDueEvents, acquirePostMutex, holdAutoLoop, setTimer, isTimerSet: (name: string) => getTimer(name) !== -1 };
}

describe("autoLoop", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    // Compiling the whole script takes longer than an async test may.
    beforeAll(() => { loadPage(); });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOON);
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain("www.hentaiheroes.com", "/shop.html");
        MockHelper.mockPage("shop", `<div id="sMenuButton"></div><div id="sMenu" style="display: none"></div>`);
        MockHelper.mockGameGlobals({
            heroLevel: 500,
            // The look at the contests would keep the blocks from their tick.
            settings: { master: "true", paranoia: "false", waitforContest: "false" },
        });
        setEnergies({});
        setTemp("autoLoop", "true");
        setTemp("lastActionPerformed", "none");
        localStorage.setItem(INTERVAL_KEY, "700");
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        restoreLocation();
    });

    function setEnergies(changes: Record<string, number>) {
        const amounts = { fight: 5, kiss: 5, quest: 5, challenge: 5, worship: 5, drill: 5, ...changes };
        Object.assign(unsafeWindow.shared!.Hero!.energies, Object.fromEntries(
            Object.entries(amounts).map(([name, amount]) => [name, { amount, max_regen_amount: 10 }])));
    }

    describe("lets the blocks act", () => {
        it("while the script is switched on", async () => {
            const { tick, runBlocks } = loadPage();
            await tick();
            expect(runBlocks).toHaveBeenCalledTimes(1);
            expect(runBlocks.mock.calls[0][0]).toMatchObject({ currentPage: "shop", canCollectCompetitionActive: true });
        });

        it("after the scan for due events, whose answer holds for this tick only", async () => {
            const { tick, runBlocks, readDueEvents } = loadPage();
            const seen: unknown[] = [];
            runBlocks.mockImplementation(async () => { seen.push(readDueEvents()); });
            const showHome = (...ids: string[]) => MockHelper.mockPage("home", `<div id="contains_all"><div id="homepage">
                ${ids.map((id) => `<div class="event-widget"><a rel="${id.replace(/_\d+$/, "")}" href="/event.html?tab=${id}"><p>Event Name</p></a></div>`).join("")}
            </div></div>`);
            setSetting("plusEvent", "true");
            setSetting("bossBangEvent", "true");

            showHome("event_1", "boss_bang_event_2");
            await tick();
            showHome();
            await tick();

            expect(seen).toEqual([
                { eventIDs: ["event_1"], bossBangEventIDs: ["boss_bang_event_2"] },
                { eventIDs: [], bossBangEventIDs: [] },
            ]);
        });

        it("in a paranoia burst", async () => {
            setSetting("paranoia", "true");
            setTemp("burst", "true");
            const { tick, runBlocks, setTimer } = loadPage();
            setTimer("paranoiaSwitch", 60);
            await tick();
            expect(runBlocks).toHaveBeenCalledTimes(1);
        });

        it.each([
            { title: "switched off", prepare: () => setSetting("master", "false") },
            { title: "in a paranoia rest", prepare: () => { setSetting("paranoia", "true"); setTemp("burst", "false"); } },
            { title: "the settings menu is open", prepare: () => { document.getElementById("sMenu")!.style.display = "flex"; } },
            {
                title: "the game's menu is open",
                prepare: () => {
                    document.body.innerHTML += `<div id="contains_all"><nav><div rel="content" style="display: block"></div></nav></div>`;
                },
            },
        ])("but not while: $title", async ({ prepare }) => {
            prepare();
            const { tick, runBlocks, setTimer } = loadPage();
            setTimer("paranoiaSwitch", 60);
            await tick();
            expect(runBlocks).not.toHaveBeenCalled();
        });

        it("but not while a calculation holds them, and says so every two seconds at most", async () => {
            const { tick, runBlocks, holdAutoLoop } = loadPage();
            holdAutoLoop("a test");
            await tick();
            await tick();
            expect(runBlocks).not.toHaveBeenCalled();
            expect(readLog().match(/Automation held by a test\./g)).toHaveLength(1);
        });

        it("but not while a request of the game runs", async () => {
            const { tick, runBlocks, acquirePostMutex } = loadPage();
            acquirePostMutex("a test");
            await tick();
            expect(runBlocks).not.toHaveBeenCalled();
            expect(readLog()).toContain("POST in flight, deferring action handlers this tick");
        });
    });

    describe("the last action", () => {
        it("is what the blocks leave behind while they are busy", async () => {
            const { tick, runBlocks } = loadPage();
            runBlocks.mockImplementation(async (context) => { context.busy = true; context.lastActionPerformed = "troll"; });
            await tick();
            expect(readTemp("lastActionPerformed")).toBe("troll");
        });

        it.each([
            { title: "is forgotten after an idle tick", busy: false, expected: "none" },
            { title: "stays when nobody knows whether the tick was idle", busy: undefined, expected: "troll" },
        ])("$title", async ({ busy, expected }) => {
            setTemp("lastActionPerformed", "troll");
            const { tick, runBlocks } = loadPage();
            runBlocks.mockImplementation(async (context) => { context.busy = busy; });
            await tick();
            expect(readTemp("lastActionPerformed")).toBe(expected);
        });

        it("stays while the script is switched off", async () => {
            setSetting("master", "false");
            setTemp("lastActionPerformed", "troll");
            await loadPage().tick();
            expect(readTemp("lastActionPerformed")).toBe("troll");
        });
    });

    describe("the change between burst and rest", () => {
        beforeEach(() => {
            setSetting("paranoia", "true");
            setSetting("paranoiaSpendsBefore", "false");
            setSetting("paranoiaSettings", "140-320/Day:5000-6000/24:Day");
            setTemp("burst", "true");
        });

        it("happens once its timer is over", async () => {
            await loadPage().tick();
            expect(readTemp("burst")).toBe("false");
        });

        it.each([
            { title: "the timer runs", prepare: ({ setTimer }: ReturnType<typeof loadPage>) => setTimer("paranoiaSwitch", 60) },
            { title: "a calculation holds the loop", prepare: ({ holdAutoLoop }: ReturnType<typeof loadPage>) => holdAutoLoop("a test") },
            { title: "the loop is switched off", prepare: () => setTemp("autoLoop", "false") },
            {
                title: "a block is busy",
                prepare: ({ runBlocks }: ReturnType<typeof loadPage>) =>
                    runBlocks.mockImplementation(async (context) => { context.busy = true; }),
            },
        ])("waits while $title", async ({ prepare }) => {
            const page = loadPage();
            prepare(page);
            await page.tick();
            expect(readTemp("burst")).toBe("true");
        });

        it.each([
            { burst: "true", then: "false", change: "a burst into the rest" },
            { burst: "false", then: "true", change: "a rest into the next burst" },
        ])("waits for the player to close the menu, and then turns $change", async ({ burst, then }) => {
            setTemp("burst", burst);
            const menu = document.getElementById("sMenu")!;
            menu.style.display = "flex";
            const { tick } = loadPage();
            await tick();
            expect([readTemp("burst"), readTemp("pinfo"), readTemp("autoLoop")]).toEqual([burst, null, "true"]);
            menu.style.display = "none";
            await tick();
            expect(readTemp("burst")).toBe(then);
        });
    });

    describe("the next tick", () => {
        it("comes after the stored interval", async () => {
            const { tick, runBlocks } = loadPage();
            await tick();
            await jest.advanceTimersByTimeAsync(699);
            expect(runBlocks).toHaveBeenCalledTimes(1);
            await jest.advanceTimersByTimeAsync(1);
            expect(runBlocks).toHaveBeenCalledTimes(2);
        });

        it("does not come once the loop is switched off", async () => {
            setTemp("autoLoop", "false");
            const { tick, runBlocks } = loadPage();
            await tick();
            await jest.advanceTimersByTimeAsync(5000);
            expect(runBlocks).toHaveBeenCalledTimes(1);
            expect(readLog()).toContain("autoLoop Disabled");
        });

        it.each([
            { title: "missing", store: () => localStorage.removeItem(INTERVAL_KEY) },
            { title: "no number", store: () => localStorage.setItem(INTERVAL_KEY, "soon") },
        ])("does not come when the interval is $title; everything is set to its default", async ({ store }) => {
            store();
            const { tick, runBlocks } = loadPage();
            await tick();
            expect(localStorage.getItem(INTERVAL_KEY)).toBe("1000");
            expect(readSetting("master")).toBe("false");
            await jest.advanceTimersByTimeAsync(5000);
            expect(runBlocks).toHaveBeenCalledTimes(1);
        });
    });

    it.each([
        { title: "red while the script is off", master: "false", paranoia: "false", color: "red" },
        { title: "green while it acts", master: "true", paranoia: "false", color: "green" },
        { title: "plain while it rests", master: "true", paranoia: "true", color: "" },
    ])("keeps the menu button $title", async ({ master, paranoia, color }) => {
        setSetting("master", master);
        setSetting("paranoia", paranoia);
        setTemp("burst", "false");
        const { tick, setTimer } = loadPage();
        setTimer("paranoiaSwitch", 60);
        await tick();
        expect(document.getElementById("sMenuButton")!.style.backgroundColor).toBe(color);
    });

    describe("the energies", () => {
        const readPlan = () => (JSON.parse(readTemp("paranoiaSpendings")!) as { value: [string, number][] }).value;

        it.each(["fight", "kiss", "quest", "challenge", "worship", "drill"])(
            "takes spent %s points off the plan for the rest", async (energy) => {
                // Without a timer the burst is over, and the plan is being spent.
                const { tick } = loadPage();
                await tick();
                storeSpendingPlan({ [energy]: 4 });
                setEnergies({ [energy]: 2 });
                await tick();
                expect(readPlan()).toEqual([[energy, 1]]);
            });

        it("forgets the plan while the burst still lasts", async () => {
            storeSpendingPlan({ fight: 4 });
            const { tick, setTimer } = loadPage();
            setTimer("paranoiaSwitch", 60);
            await tick();
            expect(readTemp("paranoiaSpendings")).toBeNull();
        });

        const TIMERS = [
            { energy: "challenge", timer: "nextLeaguesTime" },
            { energy: "kiss", timer: "nextSeasonTime" },
            { energy: "worship", timer: "nextPantheonTime" },
            { energy: "drill", timer: "nextPentaDrillTime" },
        ];

        it.each(TIMERS)("two more $energy points at once were bought: $timer ends", async ({ energy, timer }) => {
            const { tick, setTimer, isTimerSet } = loadPage();
            await tick();
            TIMERS.forEach((other) => setTimer(other.timer, 600));
            setEnergies({ [energy]: 7 });
            await tick();
            expect(TIMERS.filter((other) => !isTimerSet(other.timer)).map((other) => other.timer)).toEqual([timer]);
        });

        it("one more point has only refilled", async () => {
            const { tick, setTimer, isTimerSet } = loadPage();
            await tick();
            TIMERS.forEach(({ timer }) => setTimer(timer, 600));
            setEnergies({ challenge: 6, kiss: 6, worship: 6, drill: 6 });
            await tick();
            expect(TIMERS.every(({ timer }) => isTimerSet(timer))).toBe(true);
        });

        it("remembers the points across the pages of this tab", async () => {
            await loadPage().tick();
            expect(JSON.parse(readTemp("CheckSpentPoints")!))
                .toEqual({ fight: 5, kiss: 5, quest: 5, challenge: 5, worship: 5, drill: 5 });
            const { tick, setTimer, isTimerSet } = loadPage();
            setTimer("nextSeasonTime", 600);
            setEnergies({ kiss: 8 });
            await tick();
            expect(isTimerSet("nextSeasonTime")).toBe(false);
        });
    });
});
