import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const pageData = unsafeWindow as unknown as Record<string, unknown>;

// The tools are asked through the page handler. Loading the script anew stands
// for a page load, calling showPage again for the next tick.
function loadPage(currentPage: string) {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage,
    };
    return { showPage: () => handlePageSpecific(context) };
}

/** Everything logged so far; the log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
/** The address the script goes to, null while it stays. */
const readTarget = () => /GotoPage : (\S+) in/.exec(readLog())?.[1] ?? null;

/** The harem page with the panel of one girl open. */
function showHarem({ girl = "11", isOwned = true } = {}) {
    MockHelper.mockPage("harem", `
        <div id="contains_all"><section>
            <div id="harem_left"></div>
            <div id="harem_right">
                <div class="opened" girl="${girl}">
                    ${isOwned ? `<div class="avatar-box"></div>` : ""}
                    <div class="middle_part"><img class="avatar" src="silhouette.png"></div>
                </div>
            </div>
        </section></div>`);
}

const setSalaryManager = (lists: Record<string, unknown>) => {
    (pageData.shared as Record<string, unknown>).GirlSalaryManager = lists;
};
const listed = (id: number, shards?: number) => ({ gId: id, gData: { shards } });

const savedMenuCommand = GM_registerMenuCommand;
const savedAddStyle = GM_addStyle;
const savedRects = HTMLElement.prototype.getClientRects;
const restoreLocation = MockHelper.snapshotLocation();
let menuCommands: [string, () => void][];
const runCommand = (name: string) => { menuCommands.find(([known]) => known === name)![1](); };

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    localStorage.clear();
    sessionStorage.clear();
    setTemp("autoLoop", "true");
    setSetting("showHaremTools", "true");
    setSetting("showHaremAvatarMissingGirls", "false");
    MockHelper.mockDomain("www.hentaiheroes.com", "characters.html");
    MockHelper.mockHeroLevel(100);
    (pageData.shared as { Hero: Record<string, unknown> }).Hero.currencies = { soft_currency: 7000 };
    menuCommands = [];
    window.GM_registerMenuCommand = ((name: string, run: () => void) => { menuCommands.push([name, run]); }) as typeof GM_registerMenuCommand;
    // jsdom lays nothing out; jQuery's :visible needs a client rect.
    HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
        return (this.closest(`[style*="display: none"]`) ? [] : [{}]) as unknown as DOMRectList;
    };
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    window.GM_registerMenuCommand = savedMenuCommand;
    window.GM_addStyle = savedAddStyle;
    HTMLElement.prototype.getClientRects = savedRects;
    for (const name of ["shared", "girlsDataList", "girls_data_list", "availableGirls"]) delete pageData[name];
    document.body.innerHTML = "";
    restoreLocation();
});

describe("the tools on the harem page", () => {
    it("lead to the page of the opened girl", async () => {
        showHarem({ girl: "11" });
        await loadPage("harem").showPage();

        const link = $("#harem_right .middle_part #goToGirlPage");
        expect(link.text()).toBe("Girl page");
        expect(link.attr("href")).toBe("/girl/11?resource=experience");
        expect(link.css("display")).not.toBe("none");
        expect(link.siblings(".tooltipHHtext").text()).toBe("Open the girl management page");
    });

    it("lead there from the menu of the script manager, to the girl opened by then", async () => {
        showHarem({ girl: "11" });
        await loadPage("harem").showPage();
        $("#harem_right .opened").attr("girl", "12");
        runCommand("Girl page");
        expect(readTarget()).toBe("/girl/12?resource=experience");
    });

    it("hide the link for a girl the player does not own", async () => {
        showHarem({ isOwned: false });
        await loadPage("harem").showPage();
        expect($("#goToGirlPage").css("display")).toBe("none");
        expect(menuCommands.map(([name]) => name)).not.toContain("Girl page");
    });

    it("are drawn once, and the link again when the game has replaced the panel", async () => {
        showHarem({ girl: "11" });
        const { showPage } = loadPage("harem");
        await showPage();
        await showPage();
        expect($("[id=goToGirlPage]")).toHaveLength(1);
        expect($("[id=girlListMenu]")).toHaveLength(1);
        expect(menuCommands.map(([name]) => name)).toEqual([
            "Fill current XP of filtered girls", "Fill current affection of filtered girls", "Girl page", "Girl list menu",
        ]);

        $("#harem_right").html(`<div class="opened" girl="12"><div class="avatar-box"></div><div class="middle_part"></div></div>`);
        await showPage();
        expect($("#goToGirlPage").attr("href")).toBe("/girl/12?resource=experience");
        expect($("[id=girlListMenu]")).toHaveLength(1);
    });

    const countEntries = (name: string) => menuCommands.filter(([known]) => known === name).length;

    it("add the style and the menu entry of the girl page once, for one girl after the other", async () => {
        const styles: string[] = [];
        window.GM_addStyle = ((css: string) => { styles.push(css); }) as unknown as typeof GM_addStyle;
        showHarem({ girl: "11" });
        const { showPage } = loadPage("harem");
        await showPage();
        $("#harem_right").html(`<div class="opened" girl="12"><div class="avatar-box"></div><div class="middle_part"></div></div>`);
        await showPage();

        expect($("#goToGirlPage").attr("href")).toBe("/girl/12?resource=experience");
        expect(styles.filter((css) => css.includes(".goToGirlPage"))).toHaveLength(1);
        expect(countEntries("Girl page")).toBe(1);
    });

    it("add the fill commands once on a page without the section of the harem", async () => {
        setSetting("showHaremTools", "false");
        MockHelper.mockPage("harem", `<div id="harem_right"></div>`);
        const { showPage } = loadPage("harem");
        await showPage();
        await showPage();
        expect(menuCommands.map(([name]) => name)).toEqual([
            "Fill current XP of filtered girls", "Fill current affection of filtered girls",
        ]);
    });

    it("add the menu entry of the run menu once, when the button is drawn again", async () => {
        showHarem();
        const { showPage } = loadPage("harem");
        await showPage();
        $("#harem_left").empty();
        await showPage();
        expect($("[id=girlListMenu]")).toHaveLength(1);
        expect(countEntries("Girl list menu")).toBe(1);
    });

    it("add the menu entry of the run menu once on a page without the list side", async () => {
        showHarem();
        $("#harem_left").remove();
        const { showPage } = loadPage("harem");
        await showPage();
        await showPage();
        expect(countEntries("Girl list menu")).toBe(1);
    });

    it("stay away while switched off, but not the commands in the menu of the script manager", async () => {
        setSetting("showHaremTools", "false");
        showHarem();
        await loadPage("harem").showPage();
        expect($("#goToGirlPage, #girlListMenu")).toHaveLength(0);
        expect(menuCommands.map(([name]) => name)).toEqual([
            "Fill current XP of filtered girls", "Fill current affection of filtered girls",
        ]);
    });
});

describe("the images of a missing girl", () => {
    const missing = { id_girl: "11", name: "Girl A", images: { ava: ["a0.png", "a1.png"] } };
    const readImages = () => $("#harem_right .opened .middle_part .hhava").toArray().map((image) => $(image).attr("src"));

    beforeEach(() => {
        setSetting("showHaremAvatarMissingGirls", "true");
        pageData.girlsDataList = { 11: missing };
    });

    it("take the place of the silhouette", async () => {
        showHarem({ isOwned: false });
        const { showPage } = loadPage("harem");
        await showPage();
        await showPage();
        expect(readImages()).toEqual(["a0.png", "a1.png"]);
        expect($("img[src='silhouette.png']").css("display")).toBe("none");
    });

    it.each([
        ["no images", undefined],
        ["no list of avatars", {}],
        ["an empty list of avatars", { ava: [] }],
    ])("leave the silhouette of a girl with %s", async (_case, images) => {
        const styles: string[] = [];
        window.GM_addStyle = ((css: string) => { styles.push(css); }) as unknown as typeof GM_addStyle;
        setSetting("showHaremTools", "false");
        pageData.girlsDataList = { 11: { ...missing, images } };
        showHarem({ isOwned: false });
        await loadPage("harem").showPage();
        expect(readImages()).toEqual([]);
        expect($("img[src='silhouette.png']").css("display")).not.toBe("none");
        expect(styles).toEqual([]);
    });

    it("add their styles once for one girl after the other", async () => {
        const styles: string[] = [];
        window.GM_addStyle = ((css: string) => { styles.push(css); }) as unknown as typeof GM_addStyle;
        setSetting("showHaremTools", "false");
        pageData.girlsDataList = { 11: missing };
        showHarem({ isOwned: false });
        const { showPage } = loadPage("harem");
        await showPage();
        // The game draws the panel anew for the next girl.
        $("#harem_right .hhava").remove();
        await showPage();
        expect(styles.filter((css) => css.includes(".hhava"))).toHaveLength(1);
        expect(styles.filter((css) => css.includes(".middle_part"))).toHaveLength(1);
    });

    it("are not shown for an owned girl", async () => {
        showHarem({ isOwned: true });
        await loadPage("harem").showPage();
        expect(readImages()).toEqual([]);
        expect($("img[src='silhouette.png']").css("display")).not.toBe("none");
    });

    it("are not shown while switched off", async () => {
        setSetting("showHaremAvatarMissingGirls", "false");
        showHarem({ isOwned: false });
        await loadPage("harem").showPage();
        expect(readImages()).toEqual([]);
        expect($("img[src='silhouette.png']").css("display")).not.toBe("none");
    });

    it("are left out for a girl the page does not list, and the other tools still come", async () => {
        showHarem({ girl: "99", isOwned: false });
        await loadPage("harem").showPage();
        expect(readImages()).toEqual([]);
        expect($("#girlListMenu")).toHaveLength(1);
    });
});

describe("a run over the listed girls", () => {
    /** Opens the popup and clicks the button with this text. */
    async function choose(button: string) {
        showHarem();
        await loadPage("harem").showPage();
        $("#girlListMenu").trigger("click");
        $("#HHAutoPopupGlobalContent .myButton").filter((_i, el) => $(el).text() === button).trigger("click");
    }

    beforeEach(() => {
        setSalaryManager({ girlsMap: { 11: listed(11, 100), 12: listed(12, 99), 13: listed(13, 100) } });
    });

    it("is offered in a popup", async () => {
        showHarem();
        await loadPage("harem").showPage();
        expect($("#girlListMenu").text()).toBe("+");
        $("#girlListMenu").trigger("click");
        expect($("#HHAutoPopupGlobalTitle").text()).toBe("Girl list menu");
        expect($("#HHAutoPopupGlobalPopup").attr("class")).toBe("GirlListMenu");
        expect($("#HHAutoPopupGlobalContent span.optionsBoxTitle").toArray().map((el) => $(el).text()))
            .toEqual(["Experience", "Affection", "Skills"]);
        expect($("#HHAutoPopupGlobalContent .myButton").toArray().map((el) => $(el).text())).toEqual([
            "Fill current XP of filtered girls", "Fill all XP of filtered girls",
            "Fill current affection of filtered girls", "Fill all affection of filtered girls",
            "Full upgrade of filtered girls", "Give all skill of filtered girls",
        ]);
    });

    it("opens the same popup from the menu of the script manager", async () => {
        showHarem();
        await loadPage("harem").showPage();
        runCommand("Girl list menu");
        expect($("#HHAutoPopupGlobalTitle").text()).toBe("Girl list menu");
    });

    it.each([
        // button, what the girls get, to the end, last grade paid
        ["Fill current XP of filtered girls", "experience", null, null],
        ["Fill all XP of filtered girls", "experience", "true", null],
        ["Fill current affection of filtered girls", "affection", null, null],
        ["Fill all affection of filtered girls", "affection", "true", null],
        ["Full upgrade of filtered girls", "affection", "true", "true"],
        ["Give all skill of filtered girls", "skills", "true", "true"],
    ])("starts with %p", async (button, action, goesToEnd, paysLastGrade) => {
        await choose(button);

        expect(readTemp("haremGirlActions")).toBe(action);
        expect(readTemp("haremGirlMode")).toBe("list");
        expect(readTemp("haremGirlEnd")).toBe(goesToEnd);
        expect(readTemp("haremGirlPayLast")).toBe(paysLastGrade);
        expect(JSON.parse(readTemp("filteredGirlsList")!)).toEqual(["11", "13"]);
        expect(Number(readTemp("haremMoneyOnStart"))).toBe(7000);
        expect(readTemp("lastActionPerformed")).toBe("haremGirl");
        expect(readTemp("autoLoop")).toBe("false");
        expect(readTarget()).toBe(`/girl/11?resource=${action}`);
    });

    it.each([
        ["Fill current XP of filtered girls", "experience"],
        ["Fill current affection of filtered girls", "affection"],
    ])("starts from the menu of the script manager with %p, also while the tools are off", async (command, action) => {
        setSetting("showHaremTools", "false");
        showHarem();
        await loadPage("harem").showPage();
        runCommand(command);
        expect(readTemp("haremGirlMode")).toBe("list");
        expect(readTemp("haremGirlEnd")).toBeNull();
        expect(readTarget()).toBe(`/girl/11?resource=${action}`);
    });

    it("keeps the money noted by an earlier run", async () => {
        setTemp("haremMoneyOnStart", "9000");
        await choose("Fill current XP of filtered girls");
        expect(Number(readTemp("haremMoneyOnStart"))).toBe(9000);
    });

    it("does not start without a girl", async () => {
        setSalaryManager({ girlsMap: { 12: listed(12, 99) } });
        await choose("Full upgrade of filtered girls");
        expect(readTarget()).toBeNull();
        expect(readTemp("autoLoop")).toBe("true");
        for (const name of [
            "haremGirlActions", "haremGirlMode", "haremGirlEnd", "haremGirlPayLast", "haremMoneyOnStart", "filteredGirlsList",
        ]) expect(readTemp(name)).toBeNull();
        expect(readTemp("lastActionPerformed")).not.toBe("haremGirl");
    });

    describe("takes the owned girls", () => {
        const loaded = { 21: { id_girl: 21, shards: 100 }, 22: { id_girl: 22, shards: 50 }, 23: { id_girl: 23 } };
        const second = [listed(31, 99), listed(32, 100)];

        it.each([
            ["the filtered list, before all others", { girlsMap: { 11: listed(11, 100) }, girlsListSec: second }, loaded, ["11"]],
            ["the filtered list, even when it is empty", { girlsMap: {}, girlsListSec: second }, loaded, null],
            ["the list of the page", { girlsListSec: second }, loaded, ["21"]],
            ["the second list of the salary manager", { girlsListSec: second }, undefined, ["32"]],
            ["nothing when the second list is empty", { girlsListSec: [] }, undefined, null],
            ["nothing without any list", undefined, undefined, null],
        ])("of %s", async (_name, manager, girlsDataList, expected) => {
            setSalaryManager(manager as Record<string, unknown>);
            if (girlsDataList) pageData.girlsDataList = girlsDataList;
            await choose("Fill current XP of filtered girls");
            expect(JSON.parse(readTemp("filteredGirlsList") ?? "null")).toEqual(expected);
        });
    });
});

describe("the export of the girls", () => {
    const HEADER = "Name,Rarity,Class,Figure,Level,Stars,Of,Left,Hardcore,Charm,Know-how,Total,Position,Eyes,Hair,Zodiac,Own,Element\r\n";
    const exported = (name: string, changes = {}) => ({
        name, rarity: "epic", class: "2", figure: "5", level: "40", graded: "1", nb_grades: "3",
        caracs: { carac1: 10.5, carac2: 20, carac3: 30 },
        position_img: "3.png", eye_color1: "00F", hair_color1: "B06", zodiac: "♈︎ Aries", element: "fire", shards: 100,
        ...changes,
    });
    // Left 3 - 1 = 2, total 10.5 + 20 + 30 = 60.5; the first three characters of the zodiac are its symbol.
    const rowOf = (name: string) => `${name},epic,2,5,40,1,3,2,10.5,20,30,60.5,3.png,00F,B06,Aries,true,fire\r\n`;

    const savedBlob = globalThis.Blob;
    const savedCreateUrl = URL.createObjectURL;
    let files: { name: string, text: string }[];

    beforeEach(() => {
        files = [];
        let text = "";
        globalThis.Blob = function (parts: string[]) { text = parts.join(""); } as unknown as typeof Blob;
        URL.createObjectURL = () => "blob:export";
        jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
            files.push({ name: this.download, text });
        });
    });

    afterEach(() => {
        globalThis.Blob = savedBlob;
        URL.createObjectURL = savedCreateUrl;
    });

    async function showWaifuPage() {
        MockHelper.mockPage("waifu", `<div id="filter_girls"></div>`);
        const page = loadPage("waifu");
        await page.showPage();
        return page;
    }

    it("is a button behind the filter, added once", async () => {
        pageData.girls_data_list = [exported("Girl A")];
        const { showPage } = await showWaifuPage();
        await showPage();
        const button = $("#filter_girls + #ExportGirlsData");
        expect(button).toHaveLength(1);
        expect(button.css("left")).toBe("");
        expect(button.css("top")).toBe("10px");
        expect(button.find(".tooltipHHtext").text()).toBe("Export Girls data.");
        expect(menuCommands.map(([name]) => name)).toEqual(["⤓"]);
    });

    it("is offered once in the menu of the script manager while the page has no filter", async () => {
        pageData.availableGirls = [exported("Girl A")];
        MockHelper.mockPage("edit-team", `<div id="late"></div>`);
        const { showPage } = loadPage("edit-team");
        await showPage();
        await showPage();
        expect(menuCommands.map(([name]) => name)).toEqual(["⤓"]);

        $("#late").html(`<div id="filter_girls"></div>`);
        await showPage();
        expect($("#filter_girls + #ExportGirlsData")).toHaveLength(1);
        expect(menuCommands.map(([name]) => name)).toEqual(["⤓"]);
    });

    it.each(["edit-team", "teams"])("has its own place on the page %p", async (pageName) => {
        pageData.availableGirls = [exported("Girl A")];
        MockHelper.mockPage(pageName, `<div id="filter_girls"></div>`);
        await loadPage(pageName).showPage();
        const button = $("#filter_girls + #ExportGirlsData");
        expect(button.css("left")).toBe("870px");
        expect(button.css("top")).toBe("80px");
        $("#ExportGirlsDataButton").trigger("click");
        expect(files.map(({ text }) => text)).toEqual([HEADER + rowOf("Girl A")]);
    });

    it("saves a line for every girl", async () => {
        pageData.girls_data_list = [exported("Girl A"), exported("Girl B")];
        pageData.availableGirls = [exported("Girl C")];
        await showWaifuPage();
        $("#ExportGirlsDataButton").trigger("click");
        expect(files).toEqual([{ name: `HH_GirlData_${NOW}.csv`, text: HEADER + rowOf("Girl A") + rowOf("Girl B") }]);
    });

    it("saves the same from the menu of the script manager", async () => {
        pageData.girls_data_list = [exported("Girl A")];
        await showWaifuPage();
        runCommand("⤓");
        expect(files.map(({ text }) => text)).toEqual([HEADER + rowOf("Girl A")]);
    });

    // Quoting as in RFC 4180: a quote inside a quoted text is doubled.
    it.each([
        ["a comma", "Girl, A", `"Girl, A"`],
        ["a quote", `Girl "A"`, `"Girl ""A"""`],
        ["a line break", "Girl\nA", `"Girl\nA"`],
        ["an apostrophe", "Girl'A", "Girl'A"],
    ])("keeps a name with %s in its column", async (_case, name, written) => {
        pageData.girls_data_list = [exported(name)];
        await showWaifuPage();
        $("#ExportGirlsDataButton").trigger("click");
        expect(files[0].text).toBe(HEADER + rowOf(written));
    });

    it("saves only the header without a list", async () => {
        await showWaifuPage();
        $("#ExportGirlsDataButton").trigger("click");
        expect(files.map(({ text }) => text)).toEqual([HEADER]);
        expect(readLog()).toContain("Girls Map was undefined...! Error, cannot export girls.");
    });

    it("stops at a girl with missing data and saves what it has", async () => {
        pageData.girls_data_list = [exported("Girl A"), exported("Girl B", { caracs: undefined }), exported("Girl C")];
        await showWaifuPage();
        $("#ExportGirlsDataButton").trigger("click");
        expect(files[0].text).toBe(HEADER + rowOf("Girl A") + "Girl B,epic,2,5,40,1,3,2,");
        expect(readLog()).toContain("Girls Map had undefined property...! Error, cannot export girls");
    });
});
