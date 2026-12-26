import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The locks and the table of the sell dialog, asked through the page handler:
// what the player clicks on the market page, what is locked then, what the
// table counts and what is kept for the next visit.

const KEY = "HHAuto_Temp_menuSellPrefs";
const store = (presets: unknown) => localStorage.setItem(KEY, JSON.stringify(presets));
const readStored = () => JSON.parse(localStorage.getItem(KEY) ?? "null");

let tick: () => void;
let menuCommands: Record<string, () => void>;

// Loading the script anew stands for a page load.
function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/Service/AutoLoopPageHandlers") as typeof import("../../../src/Service/AutoLoopPageHandlers");
    const context: AutoLoopContext = {
        busy: false, lastActionPerformed: "none", currentPower: 0, canCollectCompetitionActive: true,
        eventIDs: [], bossBangEventIDs: [], currentPage: "shop",
    };
    tick = () => { void handlePageSpecific(context); };
}

interface Piece { id: number; stat?: number; type: number; rarity: string }
// data-d in the measured form: name_add and subtype are numbers followed by a comma.
const slot = ({ id, stat, type, rarity }: Piece) => {
    const nameAdd = stat === undefined ? "" : `"name_add":${stat},`;
    const data = `{"id_member_armor":${id},"item":{${nameAdd}"rarity":"${rarity}","type":"armor"},"skin":{"subtype":${type},"wearer":"hero"}}`;
    return `<div class="slot-container"><div class="slot ${rarity}" id="piece${id}" data-d='${data}'></div></div>`;
};
const EMPTY = `<div class="slot-container"><div class="slot empty"></div></div>`;

function showArmorTab(pieces: Piece[], tab = "armor") {
    MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
    MockHelper.mockPage("shop", `<section><div id="shops">
        <div id="tabs-switcher"><div class="market-menu-switch-tab active" type="${tab}"></div></div>
        <div id="player-inventory" class="armor">${pieces.map(slot).join("")}${EMPTY}</div>
    </div></section>`);
}
const addPiece = (piece: Piece) => $("#player-inventory").append(slot(piece));
const leaveArmorTab = () => $(".market-menu-switch-tab").attr("type", "booster");

const isLocked = (id: number) => {
    const hasMark = $(`#piece${id} img.menuSellLocked`).length;
    expect(hasMark).toBe($(`#piece${id}`).is("[menuSellLocked]") ? 1 : 0);
    return hasMark === 1;
};
const lockedIds = () => $("#player-inventory .slot:not(.empty)").toArray()
    .map((element) => Number(element.id.replace("piece", ""))).filter(isLocked);

const openDialog = () => { $("#menuSell").trigger("click"); };
const cell = (stat: number | string, type: number | string, rarity: string) =>
    $("#menuSellList [menuSellFilter]").filter((_i, element) =>
        element.getAttribute("menuSellFilter") === `c:${stat};t:${type};r:${rarity}`);
const click = (element: JQuery) => {
    expect(element).toHaveLength(1);
    element[0].click();
};
const colourOf = (element: JQuery) => element.attr("itemsLockStatus");
const sellableCount = () => $("#menuSellCurrentCount").text();
const select = (...ids: number[]) => {
    $("#player-inventory .selected").removeClass("selected");
    ids.forEach((id) => $(`#piece${id}`).addClass("selected"));
};

const RARE_HEAD: Piece = { id: 1, stat: 8, type: 1, rarity: "rare" };
const RARE_HEAD_2: Piece = { id: 2, stat: 8, type: 1, rarity: "rare" };
const RARE_BODY: Piece = { id: 3, stat: 8, type: 2, rarity: "rare" };
const EPIC_HEAD: Piece = { id: 4, stat: 5, type: 1, rarity: "epic" };
const STAT_1: Piece = { id: 5, stat: 1, type: 6, rarity: "legendary" };
const STAT_16: Piece = { id: 6, stat: 16, type: 6, rarity: "legendary" };
const MYTHIC: Piece = { id: 7, type: 3, rarity: "mythic" };
const ALL = [RARE_HEAD, RARE_HEAD_2, RARE_BODY, EPIC_HEAD, STAT_1, STAT_16, MYTHIC];

const restoreLocation = MockHelper.snapshotLocation();
const savedMenuCommand = GM_registerMenuCommand;
const dialogPrototype = HTMLDialogElement.prototype;
const { showModal, close } = dialogPrototype;

beforeAll(() => { loadPage(); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, "log").mockImplementation(() => {});
    // jsdom has the element, not its methods.
    dialogPrototype.showModal = function () { this.open = true; };
    dialogPrototype.close = function () { this.open = false; };
    menuCommands = {};
    window.GM_registerMenuCommand = ((name: string, run: () => void) => { menuCommands[name] = run; }) as typeof GM_registerMenuCommand;
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_showMarketTools", "true");
    MockHelper.mockHeroLevel(321);
    loadPage();
    showArmorTab(ALL);
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    dialogPrototype.showModal = showModal;
    dialogPrototype.close = close;
    window.GM_registerMenuCommand = savedMenuCommand;
    document.body.innerHTML = "";
    restoreLocation();
});

describe("The sell tools", () => {
    it("appear once on the armor tab", () => {
        tick();
        tick();
        expect($("#menuSell, #menuSellLock, #menuSellMaskLocked, #SellDialog")).toHaveLength(4);
    });

    it("do not appear when the setting is off or on another tab", () => {
        localStorage.setItem("HHAuto_Setting_showMarketTools", "false");
        tick();
        expect($("#menuSell")).toHaveLength(0);
        localStorage.setItem("HHAuto_Setting_showMarketTools", "true");
        leaveArmorTab();
        tick();
        expect($("#menuSell")).toHaveLength(0);
    });

    it("go away with the armor tab", () => {
        tick();
        leaveArmorTab();
        tick();
        expect($("#menuSell, #menuSellLock, #menuSellMaskLocked, #SellDialog")).toHaveLength(0);
    });
});

describe("The stored locks", () => {
    it("lock the pieces of their cell as soon as the tools are there", () => {
        store({ lockRules: ["8;1;rare", "mythic;3;mythic"] });
        tick();
        expect(lockedIds()).toEqual([1, 2, 7]);
    });

    it("lock a piece that is loaded later", () => {
        store({ lockRules: ["8;1;rare"] });
        tick();
        addPiece({ id: 8, stat: 8, type: 1, rarity: "rare" });
        addPiece({ id: 9, stat: 8, type: 1, rarity: "epic" });
        tick();
        expect(lockedIds()).toEqual([1, 2, 8]);
        expect(sellableCount()).toBe("5");
    });

    it("give way to the exception of one piece in both directions", () => {
        store({ lockRules: ["8;1;rare"], lockOverrides: { 1: false, 4: true } });
        tick();
        expect(lockedIds()).toEqual([2, 4]);
    });

    it("of another tab of the browser are taken over", () => {
        store({ lockRules: ["8;1;rare"] });
        tick();
        store({ lockRules: ["8;2;rare"] });
        tick();
        expect(lockedIds()).toEqual([3]);
    });

    it.each([
        { title: "nothing", text: null },
        { title: "no JSON", text: "abc" },
        { title: "a list", text: "[1]" },
        { title: "null", text: "null" },
        { title: "fields of another type", text: `{"lockRules":"8;1;rare","lockOverrides":{"4":"yes"},"maxItems":"abc","sellNumber":-1}` },
    ])("lock nothing when the storage holds $title", ({ text }) => {
        if (text !== null) localStorage.setItem(KEY, text);
        tick();
        expect(lockedIds()).toEqual([]);
        openDialog();
        expect($("#menuSellMaxItems").val()).toBe("all");
        expect($("#menuSellNumber").val()).toBe("0");
    });

    it("keep what is readable next to what is not", () => {
        store({ lockRules: ["8;1;rare", 4], lockOverrides: { 4: true, 3: "yes" }, maxItems: " 100 ", sellNumber: 12 });
        tick();
        expect(lockedIds()).toEqual([1, 2, 4]);
        openDialog();
        expect($("#menuSellMaxItems").val()).toBe("100");
        expect($("#menuSellNumber").val()).toBe("12");
    });
});

describe("The Lock button", () => {
    beforeEach(() => { tick(); });
    const pressLock = () => { $("#menuSellLock").trigger("click"); };

    it("locks the selected piece and stores it as an exception", () => {
        select(4);
        pressLock();
        expect(lockedIds()).toEqual([4]);
        expect(readStored().lockOverrides).toEqual({ 4: true });
        pressLock();
        expect(lockedIds()).toEqual([]);
        expect(readStored().lockOverrides).toEqual({});
    });

    it("unlocks a piece of a locked cell, and only that one", () => {
        store({ lockRules: ["8;1;rare"] });
        tick();
        select(1);
        pressLock();
        expect(lockedIds()).toEqual([2]);
        expect(readStored()).toMatchObject({ lockRules: ["8;1;rare"], lockOverrides: { 1: false } });
    });

    it("does to all selected pieces what it does to the first", () => {
        store({ lockOverrides: { 3: true } });
        tick();
        select(1, 3);
        pressLock();
        expect(lockedIds()).toEqual([1, 3]);
        pressLock();
        expect(lockedIds()).toEqual([]);
    });

    it("does nothing without a selected piece", () => {
        select();
        pressLock();
        expect(lockedIds()).toEqual([]);
        expect(readStored()).toBeNull();
    });

    it("is in the menu of the userscript manager as well", () => {
        select(4);
        menuCommands["Lock/ Unlock"]();
        expect(lockedIds()).toEqual([4]);
    });
});

describe("The Mask button", () => {
    it("hides the locked pieces and shows them again", () => {
        store({ lockRules: ["8;1;rare"] });
        tick();
        const hiddenIds = () => ALL.map(({ id }) => id).filter((id) => $(`#piece${id}`).parent().css("display") === "none");
        $("#menuSellMaskLocked").trigger("click");
        expect(hiddenIds()).toEqual([1, 2]);
        menuCommands["Mask locked"]();
        expect(hiddenIds()).toEqual([]);
    });
});

describe("The table", () => {
    it("counts the sellable and all pieces per stat, type and rarity", () => {
        store({ lockOverrides: { 1: true } });
        tick();
        openDialog();
        expect(cell(8, 1, "rare").text()).toBe("1/2");
        expect(cell(8, 2, "rare").text()).toBe("1/1");
        expect(cell(5, 1, "epic").text()).toBe("1/1");
        expect(cell(5, 1, "rare").text()).toBe("");
        // Stat 1 is not the start of 16.
        expect(cell(1, 6, "legendary").text()).toBe("1/1");
        expect(cell(16, 6, "legendary").text()).toBe("1/1");
        expect(cell("mythic", 3, "mythic").text()).toBe("1/1");
        expect($("#menuSellList td.tItemsTdItems").toArray().filter((td) => td.textContent !== "")).toHaveLength(6);
    });

    it("counts a mythic piece with a stat in both rows", () => {
        showArmorTab([{ id: 1, stat: 5, type: 3, rarity: "mythic" }]);
        tick();
        openDialog();
        expect(cell(5, 3, "mythic").text()).toBe("1/1");
        expect(cell("mythic", 3, "mythic").text()).toBe("1/1");
    });

    it("has a row for each of the 16 stats and for the mythics, 30 cells each", () => {
        tick();
        openDialog();
        const rows = $("#menuSellList tbody tr");
        expect(rows).toHaveLength(17);
        rows.each((_i, row) => { expect($("td.tItemsTdItems", row)).toHaveLength(30); });
        const icons = $("#menuSellList tbody img").toArray().map((img) => img.getAttribute("src")!.split("/").pop());
        expect(icons).toEqual([...Array.from({ length: 15 }, (_x, i) => `${i + 1}.png`), "16.svg"]);
        expect(rows.last().children().first().text()).toBe("Mythic");
    });

    it("names the rarities and the types in its header", () => {
        tick();
        openDialog();
        const [rarities, types] = $("#menuSellList thead tr").toArray().map((row) => $("th", row).toArray().map((th) => th.textContent));
        expect(rarities).toEqual(["Rarity", "Common", "Rare", "Epic", "Legendary", "Mythic"]);
        expect(types).toHaveLength(31);
        expect(types.slice(1, 7)).toEqual(types.slice(25, 31));
        expect(new Set(types.slice(1, 7)).size).toBe(6);
    });

    it("colours a cell by what is locked in it", () => {
        store({ lockRules: ["8;2;rare", "3;3;common"], lockOverrides: { 1: true } });
        tick();
        openDialog();
        expect(colourOf(cell(8, 1, "rare"))).toBe("someLocked");
        expect(colourOf(cell(8, 2, "rare"))).toBe("allLocked");
        expect(colourOf(cell(5, 1, "epic"))).toBe("noneLocked");
        // Without a piece the rule decides.
        expect(colourOf(cell(3, 3, "common"))).toBe("allLocked");
        expect(colourOf(cell(3, 4, "common"))).toBe("noneLocked");
    });
});

describe("A click in the table", () => {
    beforeEach(() => {
        tick();
        openDialog();
    });

    it("locks the cell and unlocks it again", () => {
        click(cell(8, 1, "rare"));
        expect(lockedIds()).toEqual([1, 2]);
        expect(readStored().lockRules).toEqual(["8;1;rare"]);
        expect(cell(8, 1, "rare").text()).toBe("0/2");
        expect(sellableCount()).toBe("4");
        click(cell(8, 1, "rare"));
        expect(lockedIds()).toEqual([]);
        expect(readStored().lockRules).toEqual([]);
        expect(sellableCount()).toBe("6");
    });

    it("locks an empty cell for the pieces to come", () => {
        click(cell(3, 3, "common"));
        expect(colourOf(cell(3, 3, "common"))).toBe("allLocked");
        addPiece({ id: 8, stat: 3, type: 3, rarity: "common" });
        tick();
        expect(lockedIds()).toEqual([8]);
    });

    it.each<{ title: string; header: [number | string, number | string, string]; rules: number; locked: number[] }>([
        { title: "the row of a stat", header: [8, "*", "*"], rules: 30, locked: [1, 2, 3] },
        { title: "the row of the mythics", header: ["mythic", "*", "*"], rules: 30, locked: [7] },
        { title: "the column of a rarity", header: ["*", "*", "rare"], rules: 102, locked: [1, 2, 3] },
        { title: "the column of a type", header: ["*", 1, "rare"], rules: 17, locked: [1, 2] },
    ])("on $title locks all its cells", ({ header, rules, locked }) => {
        expect(colourOf(cell(...header))).toBe("noneLocked");
        click(cell(...header));
        expect(lockedIds()).toEqual(locked);
        expect(readStored().lockRules).toHaveLength(rules);
        expect(colourOf(cell(...header))).toBe("allLocked");
        click(cell(...header));
        expect(lockedIds()).toEqual([]);
        expect(readStored().lockRules).toEqual([]);
    });

    it("on stat 1 leaves the stats from 10 on alone", () => {
        click(cell(1, "*", "*"));
        expect(lockedIds()).toEqual([5]);
    });

    it("on a header locks the rest when one cell of it is unlocked", () => {
        click(cell(8, "*", "*"));
        click(cell(8, 1, "rare"));
        expect(colourOf(cell(8, "*", "*"))).toBe("noneLocked");
        click(cell(8, "*", "*"));
        expect(lockedIds()).toEqual([1, 2, 3]);
    });

    it("drops the exceptions of the loaded pieces in it and keeps the others", () => {
        store({ lockOverrides: { 1: true, 4: true, 99: true } });
        tick();
        $("#menuSellList").empty();
        openDialog();
        click(cell(8, 1, "rare"));
        expect(readStored()).toMatchObject({ lockRules: ["8;1;rare"], lockOverrides: { 4: true, 99: true } });
        click(cell(8, 1, "rare"));
        expect(lockedIds()).toEqual([4]);
    });

    it("keeps the amounts of the dialog", () => {
        store({ maxItems: "300", sellNumber: 25 });
        click(cell(8, 1, "rare"));
        expect(readStored()).toMatchObject({ maxItems: "300", sellNumber: 25 });
    });
});
