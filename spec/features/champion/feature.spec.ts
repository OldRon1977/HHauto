import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The champions through their callers: the two blocks of the pipeline, the page
// handler and the status panel. Building the team is in
// spec/mechanics/championTeam.spec.ts, the timers shared with the club champion
// are in spec/mechanics/championTimers.spec.ts.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const GIRL = 700;
const EVENT = "event_55";

interface Champion {
    /** Done of the current stage, "0" for a champion nobody has started. */
    impression?: string;
    /** The countdown on the map. */
    rest?: string;
    /** The girls the first locked stage gives; undefined for no locked stage. */
    lockedStageGirls?: number[];
}

const makeContext = (changes: Partial<AutoLoopContext> = {}) => ({
    busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true, currentPage: "home", eventIDs: [],
    bossBangEventIDs: [], currentPower: 0, ...changes,
}) as AutoLoopContext;

// The page navigation can be scheduled once per page load, so each test loads the script anew.
function loadPage() {
    jest.resetModules();
    require("../../../src/config/HHStoredVars");
    const { pipeline } = require("../../../src/Service/Pipeline.config") as typeof import("../../../src/Service/Pipeline.config");
    const { handlePageSpecific } = require("../../../src/Service/AutoLoopPageHandlers") as typeof import("../../../src/Service/AutoLoopPageHandlers");
    const { updateData } = require("../../../src/Service/InfoService") as typeof import("../../../src/Service/InfoService");
    const { acquirePostMutex } = require("../../../src/game/ajaxTracker") as typeof import("../../../src/game/ajaxTracker");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const findBlock = (name: string) => pipeline.find((block) => block.name === name)!;
    return {
        isReady: (name = "handleChampion", changes?: Partial<AutoLoopContext>) => findBlock(name).precondition(makeContext(changes)) === true,
        /** Runs the block and lets everything it has scheduled happen. */
        run: async (name = "handleChampion") => {
            const context = makeContext();
            const running = findBlock(name).steps[0].fn(context);
            await jest.advanceTimersByTimeAsync(60000);
            const result = await running;
            return { isOk: result.ok, isBusy: context.busy, action: context.lastActionPerformed };
        },
        handlePage: (page: string) => handlePageSpecific(makeContext({ currentPage: page })),
        readRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            updateData();
            return $("#pInfo li").filter((_i, row) => $(row).text().startsWith("Champions")).text();
        },
        acquirePostMutex,
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
/** Where the script went; null while it stays. */
const readTarget = () => {
    const { page, tab } = JSON.parse(readTemp("lastNavTarget") ?? "{}");
    if (!page) return null;
    return tab ? `${page} ${tab}` : page;
};

/** The map with the champions 1, 2, ... The club champion's lair comes first. */
function showMap(champions: Champion[]) {
    MockHelper.mockDomain("www.hentaiheroes.com", "champions-map.html");
    MockHelper.mockPage("champions_map", `
        <a class="champion-lair" href="/club-champion.html"><div class="champion-lair-name">Club</div></a>
        ${champions.map(({ impression = "0", rest, lockedStageGirls }, index) => `
            <a class="champion-lair" href="/champions/${index + 1}">
                <div class="champion-lair-name">Name ${rest ? `<span rel="expires">${rest}</span>` : ""}</div>
                <span class="stage-bar-tier" hh_title="${impression}/9,000"></span>
                ${lockedStageGirls ? `<div class="stage-icon locked" champion-rewards-tooltip='${JSON.stringify({
                    stage: { girl_shards: lockedStageGirls.map((id_girl) => ({ id_girl })) },
                })}'></div>` : ""}
            </a>`).join("")}`);
}

/** The battle page of champion 3. Returns the clicks on the fight button. */
function showBattlePage({ tickets = 2, impression = "5/9,000", hasFightButton = true } = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "/champions/3");
    unsafeWindow.championData = { champion: { id: 3 }, team: [], freeDrafts: 5 };
    MockHelper.mockPage("champions", `
        <div class="stage-progress-bar-wrapper" champion-healing-tooltip='{"impression_info":"${impression}"}'></div>
        <div class="input-field"><span></span><span class="tickets"></span></div>
        ${hasFightButton ? `<button rel="perform" class="blue_button_L"></button>` : ""}`);
    // jsdom has no innerText of its own.
    Object.defineProperty(document.querySelector(".tickets"), "innerText", { value: `x / ${tickets}` });
    const onFight = jest.fn();
    $("button[rel=perform]").on("click", onFight);
    return onFight;
}

function storeEventGirl(championId: number, girlId = GIRL, eventId = EVENT) {
    const girls = JSON.parse(readTemp("autoChampsEventGirls") ?? "[]");
    girls.push({ girl_id: girlId, champ_id: championId, event_id: eventId });
    setTemp("autoChampsEventGirls", JSON.stringify(girls));
}

describe("champion", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        setSetting("autoChamps", "true");
        setSetting("autoChampsFilter", "1;2;3;4;5;6");
        setSetting("showInfo", "true");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(500);
        MockHelper.mockEnergiesQuest(50, 100);
    });

    afterEach(() => {
        $(document).off();
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        unsafeWindow.championData = undefined;
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("the block is ready", () => {
        it("while the switch is on and no timer runs", () => {
            const { isReady, setTimer } = loadPage();
            expect(isReady()).toBe(true);
            setTimer("nextChampionTime", 60);
            expect(isReady()).toBe(false);
        });

        it("not while the switch is off", () => {
            setSetting("autoChamps", "false");
            expect(loadPage().isReady()).toBe(false);
        });

        it("also while the script waits for a contest", () => {
            expect(loadPage().isReady("handleChampion", { canCollectCompetitionActive: false })).toBe(true);
        });
    });

    describe("on the way", () => {
        it("goes to the map first", async () => {
            expect(await loadPage().run()).toEqual({ isOk: true, isBusy: true, action: "champion" });
            expect(readTarget()).toBe("/champions-map.html");
        });

        it.each<[string, Champion[], string]>([
            ["the first champion who is started", [{}, { impression: "12" }, { impression: "7" }], "/champions/2"],
            ["not one who rests", [{ impression: "12", rest: "10m" }, { impression: "7" }], "/champions/2"],
            ["home without one", [{}, { impression: "7", rest: "10m" }], "/home.html"],
        ])("picks %s", async (_case, champions, target) => {
            showMap(champions);

            expect((await loadPage().run()).isBusy).toBe(target !== "/home.html");

            expect(readTarget()).toBe(target);
        });

        it("leaves out the champions the player does not name", async () => {
            setSetting("autoChampsFilter", "3");
            showMap([{ impression: "7" }, { impression: "7" }, { impression: "7" }]);
            await loadPage().run();
            expect(readTarget()).toBe("/champions/3");
        });

        it("starts a champion when the player wants that", async () => {
            setSetting("autoChampsForceStart", "true");
            showMap([{ rest: "10m" }, {}]);
            await loadPage().run();
            expect(readTarget()).toBe("/champions/2");
        });
    });

    describe("for an event girl", () => {
        beforeEach(() => {
            setSetting("autoChampsForceStartEventGirl", "true");
            storeEventGirl(2);
        });

        it("starts the champion who has her", async () => {
            showMap([{}, { lockedStageGirls: [1, GIRL] }]);
            await loadPage().run();
            expect(readTarget()).toBe("/champions/2");
        });

        it("waits while the champion rests", async () => {
            showMap([{}, { lockedStageGirls: [GIRL], rest: "10m" }]);
            await loadPage().run();
            expect(readTarget()).toBe("/home.html");
        });

        it("reads the event again when the stage gives other girls", async () => {
            storeEventGirl(2, GIRL + 1, "event_56");
            showMap([{}, { lockedStageGirls: [1] }]);
            expect((await loadPage().run()).isBusy).toBe(true);
            expect(readTarget()).toBe(`event ${EVENT}`);
        });

        it("fights a champion before the one whose girl is gone", async () => {
            showMap([{ impression: "7" }, { lockedStageGirls: [1] }]);
            await loadPage().run();
            expect(readTarget()).toBe("/champions/1");
        });

        it.each<[string, Champion]>([
            ["gives no girl", { lockedStageGirls: [] }],
            ["is missing", {}],
        ])("does nothing for her when the locked stage %s", async (_case, champion) => {
            showMap([{}, champion]);
            await loadPage().run();
            expect(readTarget()).toBe("/home.html");
        });

        it("does nothing while the switch is off", async () => {
            setSetting("autoChampsForceStartEventGirl", "false");
            showMap([{}, { lockedStageGirls: [GIRL] }]);
            await loadPage().run();
            expect(readTarget()).toBe("/home.html");
        });
    });

    describe("the timer from the map", () => {
        /** The seconds the page handler sets. */
        async function readWait(champions: Champion[]) {
            showMap(champions);
            const { handlePage, getSecondsLeft } = loadPage();
            await handlePage("champions_map");
            await jest.advanceTimersByTimeAsync(499);
            expect(getSecondsLeft("nextChampionTime")).toBe(0);
            await jest.advanceTimersByTimeAsync(1);
            return getSecondsLeft("nextChampionTime");
        }

        it.each<[string, Champion[], number]>([
            ["an hour when nobody rests", [{}, {}], 3600],
            ["the longest rest below half an hour", [{ rest: "5m" }, { rest: "20m" }, { rest: "2h" }], 1200],
            ["the longest rest when all are longer", [{ rest: "1h" }, { rest: "2h" }], 7200],
            ["nothing when one can be fought", [{ rest: "5m" }, { impression: "7" }], 0],
        ])("is %s", async (_case, champions, seconds) => {
            expect(await readWait(champions)).toBe(seconds);
        });

        it("ignores the champions the player does not name", async () => {
            setSetting("autoChampsFilter", "1");
            expect(await readWait([{ rest: "5m" }, { rest: "20m" }])).toBe(300);
        });

        it("is nothing when a champion is to be started", async () => {
            setSetting("autoChampsForceStart", "true");
            expect(await readWait([{ rest: "5m" }, {}])).toBe(0);
        });

        it("is nothing for an event girl who can be won, and as usual for one who is gone", async () => {
            setSetting("autoChampsForceStartEventGirl", "true");
            storeEventGirl(2);
            expect(await readWait([{ rest: "5m" }, { lockedStageGirls: [GIRL] }])).toBe(0);
            expect(await readWait([{ rest: "5m" }, { lockedStageGirls: [1] }])).toBe(300);
        });

        it("is not set while the switch is off", async () => {
            setSetting("autoChamps", "false");
            expect(await readWait([{ rest: "5m" }])).toBe(0);
        });

        it("is set by the block when it finds nobody", async () => {
            showMap([{ rest: "10m" }]);
            const { run, getTimer } = loadPage();
            await run();
            expect(getTimer("nextChampionTime")).toBe(NOW + 600_000);
        });

        it("is not set again on the same page", async () => {
            showMap([{ rest: "10m" }]);
            const { handlePage, run, clearTimer, getTimer } = loadPage();
            await handlePage("champions_map");
            await jest.advanceTimersByTimeAsync(500);
            clearTimer("nextChampionTime");

            await handlePage("champions_map");
            await jest.advanceTimersByTimeAsync(500);
            await run();

            expect(getTimer("nextChampionTime")).toBe(-1);
        });
    });

    describe("the battle page", () => {
        it("uses a ticket and goes back to the map", async () => {
            const onFight = showBattlePage();
            expect((await loadPage().run()).isBusy).toBe(true);
            expect(onFight).toHaveBeenCalledTimes(1);
            expect(readTarget()).toBe("/champions-map.html");
        });

        it("builds no team in the middle of a stage", async () => {
            setSetting("autoBuildChampsTeam", "true");
            const onFight = showBattlePage({ impression: "1,123/9,000" });
            await loadPage().run();
            expect(onFight).toHaveBeenCalledTimes(1);
        });

        it("waits while another request is on its way", async () => {
            const onFight = showBattlePage();
            const { acquirePostMutex, run } = loadPage();
            acquirePostMutex("another");
            expect((await run()).isBusy).toBe(true);
            expect(onFight).not.toHaveBeenCalled();
            expect(readTarget()).toBeNull();
        });

        it("goes home without a fight button", async () => {
            showBattlePage({ hasFightButton: false });
            expect((await loadPage().run()).isBusy).toBe(true);
            expect(readTarget()).toBe("/home.html");
        });
    });

    describe("buying a ticket", () => {
        const BUY = "handleChampionTicket";
        let sent: Record<string, unknown>[];

        beforeEach(() => {
            setSetting("autoChampsUseEne", "true");
            setSetting("autoQuestThreshold", "0");
            sent = [];
            unsafeWindow.shared!.general = {
                hh_ajax: (params: Record<string, unknown>, onSuccess: (answer: unknown) => void) => {
                    sent.push(params);
                    onSuccess({ hero_changes: { energies: 20 } });
                },
            } as unknown as NonNullable<typeof unsafeWindow.shared>["general"];
        });

        // A ticket costs 30.
        it.each([
            { energy: 30, threshold: 0, isReady: true },
            { energy: 29, threshold: 0, isReady: false },
            { energy: 40, threshold: 39, isReady: true },
            { energy: 40, threshold: 40, isReady: false },
        ])("with energy $energy and $threshold to keep: $isReady", ({ energy, threshold, isReady }) => {
            MockHelper.mockEnergiesQuest(energy, 100);
            setSetting("autoQuestThreshold", String(threshold));
            expect(loadPage().isReady(BUY)).toBe(isReady);
        });

        it("does not depend on the switch of the champions, but on its own", () => {
            setSetting("autoChamps", "false");
            expect(loadPage().isReady(BUY)).toBe(true);
            setSetting("autoChampsUseEne", "false");
            expect(loadPage().isReady(BUY)).toBe(false);
        });

        it("waits for the loop, a contest and other actions", () => {
            const { isReady } = loadPage();
            expect(isReady(BUY, { lastActionPerformed: "champion" })).toBe(true);
            expect(isReady(BUY, { lastActionPerformed: "quest" })).toBe(false);
            expect(isReady(BUY, { busy: true })).toBe(false);
            expect(isReady(BUY, { canCollectCompetitionActive: false })).toBe(false);
            setTemp("autoLoop", "false");
            expect(isReady(BUY)).toBe(false);
        });

        it("pays with energy, tells the hero and reloads", async () => {
            const updates = jest.fn();
            Object.assign(unsafeWindow.shared!.Hero!, { updates });

            expect(await loadPage().run(BUY)).toEqual({ isOk: true, isBusy: true, action: "champion" });

            expect(sent).toEqual([{ action: "champion_buy_ticket", currency: "energy_quest", amount: "1" }]);
            expect(updates).toHaveBeenCalledWith({ energies: 20 });
            expect(readTarget()).toBe("/home.html");
        });

        it("holds the loop before it sends", async () => {
            const { pipeline } = require("../../../src/Service/Pipeline.config") as typeof import("../../../src/Service/Pipeline.config");
            await pipeline.find(({ name }) => name === BUY)!.steps[0].fn(makeContext());
            expect(readTemp("autoLoop")).toBe("false");
            expect(sent).toEqual([]);
        });

        it("reports a failure without a hero, and the loop goes on", async () => {
            const { run } = loadPage();
            delete unsafeWindow.shared!.Hero;
            expect(await run(BUY)).toEqual({ isOk: false, isBusy: false, action: "none" });
            expect(sent).toEqual([]);
            expect(readTemp("autoLoop")).toBe("true");
        });
    });

    describe("the row of the status panel", () => {
        it("shows the time until the next look", () => {
            const { readRow, setTimer } = loadPage();
            setTimer("nextChampionTime", 65);
            expect(readRow()).toBe("Champions01:05");
        });

        it("is not there while the switch is off", () => {
            setSetting("autoChamps", "false");
            expect(loadPage().readRow()).toBe("");
        });
    });
});
