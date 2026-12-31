import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The run of the harem tools on a girl's page: what it shows, where it goes next
// and how it ends. Asked through the page handler, as on a page load. What the
// run does with the girl is in the other specs of this folder.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`HHAuto_Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const pageData = unsafeWindow as unknown as Record<string, unknown>;

/** What was clicked on the page, in order. */
let clicks: string[];
/** The tabs with an enabled "max out" button. */
let maxOut: string[];

function showPage() {
    const tab = (name: string) => `<div id="${name}"><div class="girl-resource-section"><div class="bar-section"></div></div></div>`;
    MockHelper.mockPage("girl", `<div class="girl-leveler-panel"><div class="girl-section"></div></div>
        <div id="girl-leveler-tabs"></div>${tab("affection")}${tab("experience")}
        <div id="skills"><div class="main-skill-block"><div class="available-resources"><span class="resource-value">25</span></div></div></div>`);
    for (const name of maxOut) {
        $(`<button id="girl-leveler-max-out-${name}">Max</button>`).appendTo("#hh_hentai").on("click", () => {
            clicks.push(`max out ${name}`);
            $(`<div id="girl_max_out_popup"><button class="blue_button_L" confirm_callback="1">Yes</button></div>`)
                .appendTo("#hh_hentai").find("button").on("click", () => { clicks.push("yes"); });
        });
    }
}

function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "girl",
    };
    return { context, tick: () => handlePageSpecific(context) };
}

async function openGirl(forMs = 120_000) {
    MockHelper.mockDomain("www.hentaiheroes.com", "/girl/11", "?resource=experience");
    showPage();
    const { context, tick } = loadPage();
    const done = tick();
    await jest.advanceTimersByTimeAsync(forMs);
    await done;
    return { context, tick };
}

const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
/** The newest message is the first on the page. */
const readMessages = () => $("[id=popup_message_harem]").toArray()
    .map((message) => $(message).text().replace(/\s+/g, " ").replace("×", "").trim());

function setGirl(values: Record<string, unknown>) {
    pageData.girl = {
        name: "Player_1", id_girl: 11, level: 300, level_cap: 350, graded: 1, nb_grades: 3, awakening_costs: 80,
        class: 1, element: "sun", figure: 5, Xp: { cur: 7 }, ...values,
    };
}

function setMoney(amount: number) {
    (pageData.shared as { Hero: { currencies: unknown } }).Hero.currencies = { soft_currency: amount };
}

function startRun(mode: string, action: string, values: Record<string, unknown> = {}) {
    setTemp("haremGirlActions", action);
    setTemp("haremGirlMode", mode);
    for (const [name, value] of Object.entries(values)) setTemp(name, value);
}

const teamOf = (...girlIds: number[]) => ({ team: girlIds.map((id) => ({ id_girl: id })), girlIds });

const savedMenuCommand = GM_registerMenuCommand;
const savedAddStyle = GM_addStyle;
const savedRects = HTMLElement.prototype.getClientRects;
const restoreLocation = MockHelper.snapshotLocation();

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    localStorage.clear();
    sessionStorage.clear();
    setTemp("autoLoop", "true");
    localStorage.setItem("HHAuto_Setting_showHaremTools", "false");
    localStorage.setItem("HHAuto_Setting_showHaremSkillsButtons", "false");
    MockHelper.mockHeroLevel(100);
    setMoney(3_000_000);
    setGirl({});
    pageData.player_gems_amount = { sun: { amount: 0 } };
    window.GM_registerMenuCommand = (() => undefined) as unknown as typeof GM_registerMenuCommand;
    window.GM_addStyle = (() => undefined) as unknown as typeof GM_addStyle;
    // jsdom lays nothing out; :visible asks for the boxes of the element.
    HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    clicks = [];
    maxOut = [];
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    window.GM_registerMenuCommand = savedMenuCommand;
    window.GM_addStyle = savedAddStyle;
    HTMLElement.prototype.getClientRects = savedRects;
    for (const name of ["shared", "girl", "player_gems_amount"]) delete pageData[name];
    document.body.innerHTML = "";
    restoreLocation();
});

describe("the page of a girl", () => {
    it("is left alone without a run", async () => {
        const { context } = await openGirl();
        expect(context.busy).toBe(false);
        expect(readMessages()).toEqual([]);
        expect(readTemp("autoLoop")).toBe("true");
    });

    it("gets the run once per page load", async () => {
        startRun("list", "experience", { filteredGirlsList: ["11", "12"] });
        maxOut = ["experience"];
        const { tick } = await openGirl();
        void tick();
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual(["max out experience", "yes"]);
    });

    it("ends a run whose kind is not known", async () => {
        startRun("", "experience");
        const { context } = await openGirl();
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlActions")).toBeNull();
        expect(readTemp("autoLoop")).toBe("true");
    });

    it("ends the run when the page has no data of the girl", async () => {
        startRun("list", "experience", { filteredGirlsList: ["11", "12"] });
        delete pageData.girl;
        const { context } = await openGirl();
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readTemp("autoLoop")).toBe("true");
        expect(readLog()).toContain("TypeError");
    });
});

describe("a run for one girl", () => {
    it("gives books up to the limit and ends there", async () => {
        startRun("girl", "experience", { haremGirlLimit: "350" });
        maxOut = ["experience"];
        const { context } = await openGirl();
        expect(clicks).toEqual(["max out experience", "yes"]);
        expect(readMessages()).toEqual([]);
        expect(context.busy).toBe(true);
        expect(readTemp("haremGirlMode")).toBeNull();
    });

    it("shows her level and the limit", async () => {
        startRun("girl", "experience", { haremGirlLimit: "500" });
        const { context } = await openGirl();
        expect(readMessages()).toEqual(["Give experience : Player_1 7xp, level 300/500 (5sec)"]);
        expect(context.busy).toBe(true);
        expect(readTemp("autoLoop")).toBe("false");
    });

    it("ends when the next awakening is over the limit", async () => {
        startRun("girl", "experience", { haremGirlLimit: "349" });
        maxOut = ["experience"];
        const { context } = await openGirl();
        expect(clicks).toEqual([]);
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readLog()).toContain("ERROR, no action found to be executed.");
    });

    it("shows her grade while she gets gifts", async () => {
        startRun("girl", "affection", { haremGirlEnd: "true" });
        maxOut = ["affection"];
        const { context } = await openGirl();
        expect(clicks).toEqual(["max out affection", "yes"]);
        expect(readMessages()).toEqual(["Give Affection : Player_1 1/3star (2sec)"]);
        expect(context.busy).toBe(true);
        expect(readTemp("haremGirlMode")).toBe("girl");
    });

    it("ends without gifts and without a grade to pay", async () => {
        startRun("girl", "affection", { haremGirlEnd: "true" });
        const { context } = await openGirl();
        expect(readMessages()).toEqual([]);
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readLog()).toContain("No more quest");
    });

    it("ends when she has all her grades", async () => {
        startRun("girl", "affection", { haremGirlEnd: "true" });
        setGirl({ graded: 3 });
        const { context } = await openGirl();
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readLog()).toContain("ERROR, no action found to be executed.");
    });
});

describe("a run over a list of girls", () => {
    const listOf = (...girlIds: number[]) => ({ filteredGirlsList: girlIds.map(String) });

    it("goes on to the next girl, 5 seconds shown for each that is left", async () => {
        startRun("list", "experience", listOf(10, 11, 12, 13));
        maxOut = ["experience"];
        const { context } = await openGirl();
        expect(readMessages()).toEqual(["Give experience : Maxing out Player_1 : 2/4 (15sec)"]);
        expect(readLog()).toContain("GotoPage : /girl/12?resource=experience in");
        expect(context.busy).toBe(true);
        expect(readTemp("haremGirlMode")).toBe("list");
    });

    it("says when there is nothing to give", async () => {
        startRun("list", "affection", listOf(11, 12));
        await openGirl();
        expect(clicks).toEqual([]);
        expect(readMessages()).toEqual(["Give Affection : Player_1 already maxed out, skipping : 1/2 (10sec)"]);
        expect(readLog()).toContain("GotoPage : /girl/12?resource=affection in");
    });

    it("goes back to the harem page after the last girl and ends", async () => {
        startRun("list", "experience", listOf(10, 11));
        maxOut = ["experience"];
        const { context } = await openGirl();
        expect(readMessages()).toEqual(["Give experience : Maxing out Player_1 : Last girl, going back to harem list... (5sec)"]);
        expect(readLog()).toContain("GotoPage : /characters/11 in");
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readTemp("autoLoop")).toBe("true");
    });

    it("goes back to the harem page when no girls are stored", async () => {
        startRun("list", "skills");
        await openGirl();
        expect(readLog()).toContain("ERROR: no girls stored");
        expect(readLog()).toContain("GotoPage : /characters/11 in");
    });

    it("shows what it has cost so far", async () => {
        // 10 million at the start, 3 million left.
        startRun("list", "affection", { ...listOf(11, 12), haremGirlEnd: "true", haremMoneyOnStart: "10000000" });
        await openGirl();
        expect(readMessages()).toEqual(["Give Affection : Player_1 1/3star : Girl 1/2 (10sec) For a total cost of : 7.00M"]);
    });

    it("shows the cost in a run for the skills, too", async () => {
        startRun("list", "skills", { ...listOf(11, 12), haremGirlEnd: "true", haremMoneyOnStart: "10000000" });
        await openGirl();
        expect(readMessages()).toEqual(["Give skills : Maxing out Player_1 : 1/2 (10sec) For a total cost of : 7.00M"]);
    });

    it("shows no cost while nothing was spent", async () => {
        startRun("list", "affection", { ...listOf(11, 12), haremGirlEnd: "true", haremMoneyOnStart: "3000000" });
        await openGirl();
        expect(readMessages()).toEqual(["Give Affection : Player_1 1/3star : Girl 1/2 (10sec)"]);
    });

    it("names the last girl once she has all her grades", async () => {
        startRun("list", "affection", { ...listOf(10, 11), haremGirlEnd: "true" });
        setGirl({ graded: 3 });
        await openGirl();
        expect(readMessages()).toEqual(["Give Affection : Player_1 3/3star : Girl Last girl, going back to harem list... (5sec)"]);
    });

    it.each([["experience", "Give experience"], ["skills", "Give skills"]])("shows her place for all of her %s", async (action, title) => {
        startRun("list", action, { ...listOf(11, 12), haremGirlEnd: "true" });
        await openGirl();
        expect(readMessages()).toEqual([`${title} : Maxing out Player_1 : 1/2 (10sec)`]);
        expect(readLog()).toContain(`GotoPage : /girl/12?resource=${action} in`);
    });
});

describe("a run over a team", () => {
    it("shows the place of the girl", async () => {
        startRun("team", "skills", { haremTeam: teamOf(10, 11, 12) });
        const { context } = await openGirl();
        expect(readMessages()).toEqual(["Give skills : Maxing out Player_1 : 2/3 (10sec)"]);
        expect(readLog()).toContain("GotoPage : /girl/12?resource=experience in");
        expect(context.busy).toBe(true);
    });

    it("shows the grades, then the levels in a level-up run", async () => {
        startRun("team", "levelup", { haremTeam: teamOf(11, 12) });
        await openGirl();
        expect(readMessages()).toEqual([
            "Give experience : Player_1 : 1/2 (10sec)",
            "Give Affection : Player_1 1/3 : 1/2 (10sec)",
        ]);
    });

    it("names the money when her quest costs more than there is", async () => {
        startRun("team", "levelup", { haremTeam: { ...teamOf(11, 12), levelUpTrips: { "11": Number.MAX_SAFE_INTEGER } } });
        await openGirl();
        expect(readLog()).toContain("stays 1/3 (her grade quest costs more than the money), going on with her levels");
    });

    it("goes back to the harem page after the last girl", async () => {
        startRun("team", "skills", { haremTeam: teamOf(10, 11) });
        const { context } = await openGirl();
        expect(readLog()).toContain("GotoPage : /characters/11 in");
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
    });

    it("leaves the way back to the work pause of the team page", async () => {
        startRun("team", "skills", { haremTeam: teamOf(11) });
        const pause = { since: NOW - 60_000, lastActivity: NOW - 30_000, zone: "team", zoneUrl: "/edit-team.html?battle_type=leagues" };
        setTemp("workPause", { ...pause, returnToZone: false });
        const { context } = await openGirl();
        const stored = JSON.parse(readTemp("workPause")!) as { lastActivity: number };
        expect(stored).toEqual({ ...pause, lastActivity: stored.lastActivity, returnToZone: true });
        expect(stored.lastActivity).toBeGreaterThan(NOW);
        expect(readLog()).not.toContain("GotoPage");
        expect(context.busy).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
    });
});

describe("the message on the page", () => {
    it("ends the run and reloads the page when the player closes it", async () => {
        startRun("girl", "experience", { haremGirlLimit: "500" });
        await openGirl(1000);
        $("#popup_message_harem_close").trigger("click");
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readLog()).toContain("safeReload: scheduled");
    });
});

describe("giving books from the menu of the girl", () => {
    beforeEach(() => {
        localStorage.setItem("HHAuto_Setting_showHaremTools", "true");
        maxOut = ["experience"];
    });

    async function giveBooksUpTo(limit: string) {
        await openGirl(1000);
        $("#girlMenu").trigger("click");
        $("#haremGirlGiveXPButton").trigger("click");
        $("#menuExpLevel").val(limit);
        $("#menuExpButton").trigger("click");
        await jest.advanceTimersByTimeAsync(400);
        const messages = readMessages();
        await jest.advanceTimersByTimeAsync(20_000);
        return messages;
    }

    it("starts a run for her", async () => {
        expect(await giveBooksUpTo("500")).toEqual(["Give experience : Player_1 7xp, level 300/500 (5sec)"]);
        expect(clicks).toEqual(["max out experience", "yes"]);
        expect(readTemp("haremGirlActions")).toBe("experience");
        expect(readTemp("haremGirlMode")).toBe("girl");
        expect(readTemp("haremGirlLimit")).toBe("500");
        expect(readTemp("lastActionPerformed")).toBe("haremGirl");
        expect(readTemp("autoLoop")).toBe("true");
    });

    it("ends at level 750 at the latest", async () => {
        await giveBooksUpTo("900");
        expect(readTemp("haremGirlLimit")).toBe("750");
    });

    it("gives the books at once when the limit is the next awakening", async () => {
        await giveBooksUpTo("350");
        expect(clicks).toEqual(["max out experience", "yes"]);
        expect(readMessages()).toEqual([]);
        for (const name of ["haremGirlActions", "haremGirlMode", "haremGirlLimit"]) expect(readTemp(name)).toBeNull();
        expect(readTemp("autoLoop")).toBe("true");
    });

    it("does nothing when the next awakening is over the limit", async () => {
        expect(await giveBooksUpTo("349")).toEqual([]);
        expect(clicks).toEqual([]);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readLog()).toContain("Girl and max out will be above target");
    });

    it("does nothing when she is above the limit", async () => {
        await giveBooksUpTo("300");
        expect(clicks).toEqual([]);
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readLog()).toContain("Girl already above target");
    });
});
