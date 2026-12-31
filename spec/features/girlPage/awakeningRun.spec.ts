import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// Awakening the girls of a team, one page per girl. Asked through the page handler,
// as on a page load.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`HHAuto_Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;
const readRunIds = () => JSON.parse(readTemp("awakeningRun") ?? `{"girls":[]}`).girls.map(({ id }: { id: number }) => id);
const readRefusals = () => JSON.parse(readTemp("awakeningRefusals") ?? "{}") as Record<string, { text: string }>;
const pageData = unsafeWindow as unknown as Record<string, unknown>;
const restoreLocation = MockHelper.snapshotLocation();

const queued = (id: number, cap: number, element = "sun", cost = 40) => ({ id, name: `Girl ${id}`, element, cap, cost });
let clicks: string[];

function storeRun(girls: object[], ageMs = 0) {
    setTemp("awakeningRun", { girls, returnPage: "penta_drill_arena", lastStepAtMs: NOW - ageMs });
}

function showGirl(level: number, level_cap: number, refusal = "") {
    MockHelper.mockDomain("www.hentaiheroes.com", "/girl/11", "?resource=experience");
    MockHelper.mockPage("girl", `<div id="girl-leveler-tabs"></div>
        <div id="experience"><div class="girl-resource-section"><div class="bar-section"></div></div></div>
        <button id="awaken"></button>`);
    pageData.girl = {
        id_girl: 11, name: "Girl 11", level, level_cap, awakening_costs: 40, element: "sun", rarity: "rare",
        graded: 3, nb_grades: 3, class: 1, figure: 5, Xp: { cur: 0 },
    };
    $("#awaken").on("click", () => {
        clicks.push("awaken");
        $(`<div class="popup_wrapper"><close></close><div id="awakening_popup">Max Level Increase 350 400 Awaken 40/100 ${refusal}
            <button class="awaken-btn" ${refusal && "disabled"}></button></div></div>`).appendTo("#hh_hentai")
            .find("button").on("click", () => { clicks.push("confirm"); });
        $("#hh_hentai close").on("click", () => { clicks.push("close"); });
    });
}

async function openPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true, currentPage: "girl",
    };
    const done = handlePageSpecific(context);
    await jest.advanceTimersByTimeAsync(1000);
    await done;
    return context;
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    jest.spyOn(Math, "random").mockReturnValue(0);
    // jsdom cannot navigate and says so.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    // jsdom lays nothing out; jQuery's :visible needs a client rect.
    HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_master", "true");
    setTemp("autoLoop", "true");
    clicks = [];
    MockHelper.mockHeroLevel(100);
    pageData.player_gems_amount = { sun: { amount: 100 }, water: { amount: 10 } };
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    delete unsafeWindow.shared;
    delete pageData.girl;
    delete pageData.player_gems_amount;
    document.body.innerHTML = "";
    restoreLocation();
});

describe("awakening the girls of a team", () => {
    it("awakens the girl at her cap and keeps the run for the page that loads then", async () => {
        storeRun([queued(11, 350), queued(12, 300)]);
        showGirl(350, 350);
        expect((await openPage()).busy).toBe(true);
        expect(clicks).toEqual(["awaken", "confirm"]);
        expect(readRunIds()).toEqual([11, 12]);
        expect(readTemp("autoLoop")).toBe("false");
    });

    it("goes on to the next girl once she is below her cap", async () => {
        storeRun([{ ...queued(11, 350), isTried: true }, queued(12, 300)]);
        setTemp("awakeningRefusals", { 11: { atMs: NOW, cap: 350, text: "" } });
        showGirl(350, 400);
        await openPage();
        expect(clicks).toEqual([]);
        expect(readTarget()).toBe("/girl/12");
        expect(Object.keys(readRefusals())).toEqual(["12"]);
    });

    it("goes back after the last girl", async () => {
        storeRun([queued(11, 350)]);
        showGirl(350, 400);
        await openPage();
        expect(readTarget()).toBe("/penta-drill-arena.html");
        expect(readTemp("awakeningRun")).toBeNull();
    });

    it("does not try twice when the confirmation changed nothing", async () => {
        storeRun([{ ...queued(11, 350), isTried: true }]);
        setTemp("awakeningRefusals", { 11: { atMs: NOW, cap: 350, text: "" } });
        showGirl(350, 350);
        await openPage();
        expect(clicks).toEqual([]);
        expect(readTarget()).toBe("/penta-drill-arena.html");
        expect(readRefusals()[11]).toBeDefined();
    });

    it("skips the girls at the same cap when the game wants more girls there", async () => {
        const sentence = "You need 16 more Girls on level 350 in order to Awaken.";
        storeRun([queued(11, 350), queued(12, 350), queued(13, 300)]);
        showGirl(350, 350, sentence);
        await openPage();
        expect(clicks).toEqual(["awaken", "close"]);
        expect(readTarget()).toBe("/girl/13");
        expect(readRefusals()[11].text).toBe(sentence);
        expect(readRefusals()[12].text).toBe(sentence);
        const { isAwakeningHopeless } = require("../../../src/mechanics/girlAwakening") as typeof import("../../../src/mechanics/girlAwakening");
        expect(isAwakeningHopeless({ id: 14, cap: 350 })).toBe(true);
        expect(isAwakeningHopeless({ id: 14, cap: 400 })).toBe(false);
        jest.setSystemTime(NOW + 6 * 3_600_000 + 60_000);
        expect(isAwakeningHopeless({ id: 14, cap: 350 })).toBe(false);
    });

    it("sorts out the girls without enough gems, the one on the page included", async () => {
        storeRun([queued(11, 350, "sun", 200), queued(12, 300, "water"), queued(13, 300)]);
        showGirl(350, 350);
        await openPage();
        expect(clicks).toEqual([]);
        expect(readTarget()).toBe("/girl/13");
        expect(readRefusals()[11].text).toBe("100/200 sun");
        expect(readRefusals()[12].text).toBe("10/40 water");
        expect(JSON.parse(readTemp("awakeningGems")!).amounts).toEqual({ sun: 100, water: 10 });
    });

    it.each([
        ["for a girl the run does not come to now", () => storeRun([queued(12, 300)])],
        ["for a run that was cut off", () => storeRun([queued(11, 350)], 121_000)],
        ["with the script switched off", () => {
            storeRun([queued(11, 350)]);
            localStorage.setItem("HHAuto_Setting_master", "false");
        }],
    ])("does nothing %s", async (_what, prepare) => {
        prepare();
        showGirl(350, 350);
        expect((await openPage()).busy).toBe(false);
        expect(clicks).toEqual([]);
        expect(readTarget()).toBeUndefined();
        expect(readTemp("autoLoop")).toBe("true");
    });
});
