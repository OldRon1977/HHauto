import type { AutoLoopContext } from "../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../testHelpers/MockHelpers";

// The timers of the champions and of the club champion, through what sets them:
// the map and the club page for a rest, the battle pages without a ticket.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const CHAMPION = "nextChampionTime";
const CLUB = "nextClubChampionTime";

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);

// The page navigation can be scheduled once per page load, so each test loads the script anew.
function loadPage() {
    jest.resetModules();
    require("../../src/config/HHStoredVars");
    const { pipeline } = require("../../src/Service/Pipeline.config") as typeof import("../../src/Service/Pipeline.config");
    const { setTimer, getTimer } = require("../../src/core/timers/timers") as typeof import("../../src/core/timers/timers");
    return {
        setTimer,
        /** What the block has set, in seconds from the start of the test; null for no timer. */
        readTimer: (name: string) => getTimer(name) === -1 ? null : (getTimer(name) - NOW) / 1000,
        run: async (name: string) => {
            const context = { busy: false, lastActionPerformed: "none" } as AutoLoopContext;
            // The clock stands still, so that the timers are exact.
            await pipeline.find((block) => block.name === name)!.steps[0].fn(context);
            return context.busy;
        },
    };
}

/** The champion block finds one champion, who rests. */
function showMap(rest: string) {
    MockHelper.mockDomain("www.hentaiheroes.com", "champions-map.html");
    MockHelper.mockPage("champions_map", `
        <a class="champion-lair"><div class="champion-lair-name"></div></a>
        <a class="champion-lair"><div class="champion-lair-name"><span rel="expires">${rest}</span></div>
            <span class="stage-bar-tier" hh_title="7/9,000"></span></a>`);
}

/** The club champion block finds the champion resting. */
function showClubPage(rest: string) {
    MockHelper.mockDomain("www.hentaiheroes.com", "clubs.html");
    MockHelper.mockPage("clubs", `<div class="club-champion-members-challenges"></div>
        <div class="club_champions_details_container"><div class="champion_rest_timer">
            <span rel="expires">${rest}</span></div></div>`);
    // jsdom lays nothing out; without a box the tab counts as hidden.
    document.querySelector(".club-champion-members-challenges")!.getClientRects = () => [{}] as unknown as DOMRectList;
}

function showBattlePageWithoutTickets(page: string) {
    MockHelper.mockDomain("www.hentaiheroes.com", page === "champions" ? "/champions/3" : "/club-champion.html");
    unsafeWindow.championData = { champion: { id: 3 }, fight: { active: false, participants: [] } };
    MockHelper.mockPage(page, `<button rel="perform" class="blue_button_L"></button>
        <div class="input-field"><span></span><span class="tickets"></span></div>`);
    // jsdom has no innerText of its own.
    Object.defineProperty(document.querySelector(".tickets"), "innerText", { value: "x / 0" });
}

describe("champion timers", () => {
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
        setSetting("autoClubChamp", "true");
        setSetting("autoChampAlignTimer", "true");
        setSetting("autoChampsFilter", "1;2;3;4;5;6");
        MockHelper.mockHeroLevel(500);
        MockHelper.mockEnergiesQuest(50, 100);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        unsafeWindow.championData = undefined;
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe.each([
        { block: "handleChampion", show: showMap, own: CHAMPION, other: CLUB, otherSwitch: "autoClubChamp" },
        { block: "handleClubChampion", show: showClubPage, own: CLUB, other: CHAMPION, otherSwitch: "autoChamps" },
    ])("a rest found by $block", ({ block, show, own, other, otherSwitch }) => {
        async function readWait(rest: string, otherSeconds: number) {
            show(rest);
            const { setTimer, run, readTimer } = loadPage();
            setTimer(other, otherSeconds);
            await run(block);
            expect(readTimer(other)).toBe(otherSeconds);
            return readTimer(own);
        }

        it.each([
            { name: "waits for the other one when both end within 20 minutes", rest: "2m", other: 456, wait: 456 },
            { name: "keeps the later end", rest: "10m", other: 456, wait: 600 },
            { name: "does not wait for one that takes 20 minutes", rest: "2m", other: 1200, wait: 120 },
            { name: "is not changed when it takes 20 minutes itself", rest: "20m", other: 1199, wait: 1200 },
            { name: "is not changed when it ends in 10 seconds", rest: "10s", other: 456, wait: 10 },
            { name: "waits for the other one from 11 seconds on", rest: "11s", other: 456, wait: 456 },
        ])("$name", async ({ rest, other: otherSeconds, wait }) => {
            expect(await readWait(rest, otherSeconds)).toBe(wait);
        });

        it.each(["autoChampAlignTimer", otherSwitch])("is not changed while %s is off", async (setting) => {
            setSetting(setting, "false");
            expect(await readWait("2m", 456)).toBe(120);
        });
    });

    it("the champions do not wait for a club champion who has got all the tickets he is to get", async () => {
        setTemp("clubChampLimitReached", "true");
        showMap("2m");
        const { setTimer, run, readTimer } = loadPage();
        setTimer(CLUB, 456);
        await run("handleChampion");
        expect(readTimer(CHAMPION)).toBe(120);
    });

    describe.each([
        { block: "handleChampion", page: "champions", own: CHAMPION, other: CLUB, otherSwitch: "autoClubChamp" },
        { block: "handleClubChampion", page: "club_champion", own: CLUB, other: CHAMPION, otherSwitch: "autoChamps" },
    ])("$block without a ticket", ({ block, page, own, other, otherSwitch }) => {
        it("lets both wait for an hour", async () => {
            showBattlePageWithoutTickets(page);
            const { run, readTimer } = loadPage();
            expect(await run(block)).toBe(false);
            expect([readTimer(own), readTimer(other)]).toEqual([3600, 3600]);
        });

        it("leaves the timer of the other one alone while that is off", async () => {
            setSetting(otherSwitch, "false");
            showBattlePageWithoutTickets(page);
            const { run, readTimer } = loadPage();
            await run(block);
            expect([readTimer(own), readTimer(other)]).toEqual([3600, null]);
        });
    });
});
