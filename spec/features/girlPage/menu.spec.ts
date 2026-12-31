import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The menu on a girl's page and its commands in the userscript manager, asked
// through the page handler, as on a page load. How far the books go for the
// level the player enters is in run.spec.ts.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const pageData = unsafeWindow as unknown as Record<string, unknown>;

/** What was clicked on the page, in order. */
let clicks: string[];
let menuCommands: [string, () => void][];
const runCommand = (name: string) => { menuCommands.find(([known]) => known === name)![1](); };

function showPage() {
    const tab = (name: string) => `<div id="${name}"><div class="girl-resource-section"><div class="bar-section"></div></div></div>`;
    MockHelper.mockPage("girl", `<div class="girl-leveler-panel"><div class="girl-section"></div></div>
        <div id="girl-leveler-tabs">
            <div class="switch-tab" data-tab="experience"></div><div class="switch-tab" data-tab="skills"></div></div>
        ${tab("affection")}${tab("experience")}
        <div id="skills"><div class="main-skill-block"><div class="available-resources"><span class="resource-value">25</span></div></div>
            <div class="skill-upgrade"><div class="skill-upgrade-row" skill-id="2"><button class="blue_button_L">+</button></div></div></div>`);
    $(".switch-tab").on("click", (event) => { clicks.push(`tab ${event.currentTarget.dataset.tab}`); });
    $(".skill-upgrade button").on("click", (event) => {
        clicks.push("skill 2");
        $(event.currentTarget).prop("disabled", true);
    });
    for (const name of ["affection", "experience"]) {
        $(`<button id="girl-leveler-max-out-${name}">Max</button>`).appendTo("#hh_hentai")
            .on("click", () => { clicks.push(`max out ${name}`); });
    }
}

async function openGirl() {
    MockHelper.mockDomain("www.hentaiheroes.com", "/girl/11", "?resource=experience");
    showPage();
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "girl",
    };
    const tick = () => handlePageSpecific(context);
    const done = tick();
    await jest.advanceTimersByTimeAsync(1000);
    await done;
    return { tick };
}

function setGirl(values: Record<string, unknown>) {
    pageData.girl = {
        name: "Player_1", id_girl: 11, level: 300, level_cap: 350, graded: 1, nb_grades: 3, awakening_costs: 80,
        class: 1, element: "sun", figure: 5, Xp: { cur: 7 }, ...values,
    };
}

const isPopupOpen = () => $("#HHAutoPopupGlobal").length > 0 && $("#HHAutoPopupGlobal").css("display") !== "none";
const pressEnter = () => { document.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" })); };
const countInLog = (text: string) => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n").split(text).length - 1;
};

const savedMenuCommand = GM_registerMenuCommand;
const savedAddStyle = GM_addStyle;
const savedRects = HTMLElement.prototype.getClientRects;
const restoreLocation = MockHelper.snapshotLocation();
let addedListeners: jest.SpiedFunction<typeof document.addEventListener>;

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_showHaremTools", "true");
    localStorage.setItem("HHAuto_Setting_showHaremSkillsButtons", "false");
    MockHelper.mockHeroLevel(100);
    (pageData.shared as { Hero: { currencies: unknown } }).Hero.currencies = { soft_currency: 3_000_000 };
    setGirl({});
    pageData.player_gems_amount = { sun: { amount: 80 }, water: { amount: 0 } };
    menuCommands = [];
    window.GM_registerMenuCommand = ((name: string, run: () => void) => { menuCommands.push([name, run]); }) as typeof GM_registerMenuCommand;
    window.GM_addStyle = (() => undefined) as unknown as typeof GM_addStyle;
    // jsdom lays nothing out; :visible asks for the boxes of the element.
    HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    // The document outlives a test, the listeners on it must not.
    addedListeners = jest.spyOn(document, "addEventListener");
    clicks = [];
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    for (const [type, listener] of addedListeners.mock.calls) {
        if (type === "keyup") document.removeEventListener(type, listener);
    }
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    window.GM_registerMenuCommand = savedMenuCommand;
    window.GM_addStyle = savedAddStyle;
    HTMLElement.prototype.getClientRects = savedRects;
    for (const name of ["shared", "girl", "player_gems_amount"]) delete pageData[name];
    document.body.innerHTML = "";
    restoreLocation();
});

describe("the button of the menu", () => {
    it("is beside the tabs, once per page load", async () => {
        const { tick } = await openGirl();
        await tick();
        expect($("#girl-leveler-tabs #girlMenu").length).toBe(1);
        expect($("#girlMenu").siblings(".tooltipHHtext").text()).toBe("Open girl menu");
        expect(menuCommands.map(([name]) => name)).toEqual(["Give XP to girl", "Girl menu"]);
    });

    it("is not there while the harem tools are switched off", async () => {
        localStorage.setItem("HHAuto_Setting_showHaremTools", "false");
        await openGirl();
        expect($("#girlMenu").length).toBe(0);
        expect(menuCommands.map(([name]) => name)).toEqual(["Give XP to girl"]);
    });

    it("is not there without a girl on the page", async () => {
        delete pageData.girl;
        await openGirl();
        expect($("#girlMenu").length).toBe(0);
        expect(menuCommands).toEqual([]);
        expect(countInLog("Can't add menu girl")).toBe(1);
    });
});

describe("the command for giving books", () => {
    it.each([
        ["one gem is missing", { sun: { amount: 79 } }],
        ["the page has no gems of her element", { water: { amount: 500 } }],
        ["the page has no gems at all", undefined],
    ])("is not there when %s", async (_case, gems) => {
        pageData.player_gems_amount = gems;
        await openGirl();
        expect(menuCommands.map(([name]) => name)).toEqual(["Girl menu"]);
    });

    it("asks for the level, with that of the player filled in", async () => {
        await openGirl();
        runCommand("Give XP to girl");
        expect($("#HHAutoPopupGlobalTitle").text()).toBe("Give Exp");
        expect($("#menuExpText").html()).toBe("Player_1 7xp, level 300<br>Max out button will be used until requested level is reached<br>");
        expect($("#menuExpLevel").val()).toBe("100");
        expect(clicks).toEqual([]);
    });

    it.each([
        ["1", true], ["99", true], ["499", true], ["500", true], ["699", true], ["749", true], ["750", true],
        ["751", false], ["760", false], ["800", false], ["1000", false], ["abc", false],
    ])("takes levels up to 750: %s", async (level, isValid) => {
        await openGirl();
        runCommand("Give XP to girl");
        const input = $<HTMLInputElement>("#menuExpLevel").val(level)[0];
        expect(input.validity.valid).toBe(isValid);
    });
});

describe("the menu of the girl", () => {
    it("opens from the userscript manager, too", async () => {
        await openGirl();
        runCommand("Girl menu");
        expect($("#HHAutoPopupGlobalTitle").text()).toBe("Girl menu");
        expect($("#HHAutoPopupGlobalContent span.optionsBoxTitle").toArray().map((title) => $(title).text()))
            .toEqual(["Experience", "Affection", "Skills"]);
        expect($("#HHAutoPopupGlobalContent label").toArray().map((label) => $(label).text()))
            .toEqual(["Give XP to girl", "Give max Gifts to girl", "Full upgrade girl", "Give all skill to girl"]);
    });

    it("shows the tab of the books and asks for the level", async () => {
        await openGirl();
        $("#girlMenu").trigger("click");
        $("#haremGirlGiveXPButton").trigger("click");
        expect(clicks).toEqual(["tab experience"]);
        expect($("#menuExpLevel").length).toBe(1);
        expect(isPopupOpen()).toBe(true);
    });

    it("gives gifts up to the last grade but one", async () => {
        await openGirl();
        $("#girlMenu").trigger("click");
        $("#haremGirlGiveMaxGiftsButton").trigger("click");
        expect(isPopupOpen()).toBe(false);
        expect(readTemp("haremGirlActions")).toBe("affection");
        expect(readTemp("haremGirlMode")).toBe("girl");
        expect(readTemp("haremGirlEnd")).toBe("true");
        expect(readTemp("haremGirlPayLast")).toBeNull();
        expect(readTemp("lastActionPerformed")).toBe("haremGirl");
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual(["max out affection"]);
    });

    it("notes that the last grade is paid for in a full upgrade", async () => {
        await openGirl();
        $("#girlMenu").trigger("click");
        $("#haremGirlUpgradeMaxButton").trigger("click");
        expect(readTemp("haremGirlActions")).toBe("affection");
        expect(readTemp("haremGirlMode")).toBe("girl");
        expect(readTemp("haremGirlEnd")).toBe("true");
        expect(readTemp("haremGirlPayLast")).toBe("true");
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual(["max out affection"]);
    });

    it("offers no gifts for a girl with all grades", async () => {
        setGirl({ graded: 3 });
        await openGirl();
        $("#girlMenu").trigger("click");
        for (const id of ["haremGirlGiveMaxGiftsButton", "haremGirlUpgradeMaxButton"]) {
            expect($(`#${id}`).attr("disabled")).toBe("disabled");
            $(`#${id}`).trigger("click");
        }
        expect($("#haremGirlGiveXPButton").attr("disabled")).toBeUndefined();
        expect(isPopupOpen()).toBe(true);
        expect(readTemp("haremGirlMode")).toBeNull();
    });

    it("buys the skills on their tab, without a run", async () => {
        await openGirl();
        $("#girlMenu").trigger("click");
        $("#haremGirlMaxSkillButton").trigger("click");
        expect(isPopupOpen()).toBe(false);
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual(["skill 2"]);
        expect(readTemp("haremGirlMode")).toBeNull();
    });
});

describe("Enter", () => {
    async function askForLevel() {
        await openGirl();
        runCommand("Give XP to girl");
        $("#menuExpLevel").val("350");
    }

    it("gives the books like the button", async () => {
        await askForLevel();
        pressEnter();
        expect(isPopupOpen()).toBe(false);
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual(["max out experience"]);
    });

    it("counts once, however often the level was asked for", async () => {
        await askForLevel();
        runCommand("Give XP to girl");
        $("#menuExpLevel").val("350");
        pressEnter();
        pressEnter();
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual(["max out experience"]);
    });

    it("gives nothing when the popup is closed", async () => {
        await askForLevel();
        $("#HHAutoPopupGlobalClose").trigger("click");
        pressEnter();
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual([]);
    });

    it("counts again when the level is asked for after closing", async () => {
        await askForLevel();
        $("#HHAutoPopupGlobalClose").trigger("click");
        pressEnter();
        runCommand("Give XP to girl");
        $("#menuExpLevel").val("350");
        pressEnter();
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual(["max out experience"]);
    });

    it("leaves another popup alone that has taken the place", async () => {
        await askForLevel();
        runCommand("Girl menu");
        pressEnter();
        expect(isPopupOpen()).toBe(true);
        await jest.advanceTimersByTimeAsync(20_000);
        expect(clicks).toEqual([]);
    });
});
