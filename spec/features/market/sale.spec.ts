import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The sell dialog and the sale, asked through the page handler. The market of
// these tests selects a clicked piece and takes the selected one away when its
// sell button is clicked.

const KEY = "HHAuto_Temp_menuSellPrefs";
const store = (presets: unknown) => localStorage.setItem(KEY, JSON.stringify(presets));
const readStored = () => JSON.parse(localStorage.getItem(KEY) ?? "null");
const autoLoop = () => sessionStorage.getItem("HHAuto_Temp_autoLoop");

// The script waits 0.3 to 0.7 s between two steps; a piece takes two of them.
const STEP_MS = 700;
const pass = (ms: number) => { jest.advanceTimersByTime(ms); };

let tick: () => void;
let soldIds: number[];

function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "shop",
    };
    tick = () => { void handlePageSpecific(context); };
}

interface Piece { id: number; rarity: string; data?: object }
const slot = ({ id, rarity, data }: Piece) => {
    const json = JSON.stringify({ id_member_armor: id, item: { name_add: 8, rarity, type: "armor" }, skin: { subtype: 1, wearer: "hero" }, ...data });
    return `<div class="slot-container"><div class="slot ${rarity}" id="piece${id}" data-d='${json}'></div></div>`;
};
const rare = (id: number): Piece => ({ id, rarity: "rare" });
/** A piece of a legendary set in the form the script reads it. */
const setPiece = (id: number, id_equip: string, subtype: number, stats: object): Piece =>
    ({ id, rarity: "legendary", data: { id_equip, subtype, ...stats } });

function showArmorTab(pieces: Piece[]) {
    MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
    MockHelper.mockPage("shop", `<section>
        <div id="equiped"><div class="icon class_change_btn" carac="2"></div></div>
        <div id="shops">
            <div id="tabs-switcher"><div class="market-menu-switch-tab active" type="armor"></div></div>
            <div class="menu-switch-tab-content"><button class="green_text_button" rel="sell" id="otherSell"></button></div>
            <div class="menu-switch-tab-content active">
                <button class="green_text_button" rel="sell" id="sell"></button>
                <div id="player-inventory" class="armor">${pieces.map(slot).join("")}<div class="slot empty"></div></div>
            </div>
        </div></section>`);
    const inventory = document.getElementById("player-inventory")!;
    inventory.addEventListener("click", ({ target }) => {
        const piece = (target as HTMLElement).closest(".slot");
        if (piece) select(Number(piece.id.replace("piece", "")));
    });
    document.getElementById("sell")!.addEventListener("click", () => {
        const piece = inventory.querySelector(".slot.selected");
        if (!piece) return;
        soldIds.push(Number(piece.id.replace("piece", "")));
        piece.parentElement!.remove();
    });
}
function select(id: number) {
    $("#player-inventory .selected").removeClass("selected");
    $(`#piece${id}`).addClass("selected");
}

const dialog = () => document.getElementById("SellDialog") as HTMLDialogElement;
const isShown = (id: string) => $("#" + id).css("display") !== "none";
const message = () => $("#menuSoldMessage").text().trim();
const soldCount = () => $("#menuSoldCurrentCount").text();
const markedIds = () => $("#player-inventory .slot[canBeSold]").toArray().map(({ id }) => Number(id.replace("piece", "")));

function openDialog() {
    tick();
    $("#menuSell").trigger("click");
}
function sell(amount: string) {
    $("#menuSellNumber").val(amount);
    $("#menuSellButton").trigger("click");
}

const REACHED = "Wanted sold items reached.";
const NO_MORE = "No more sellable items.";
const LOADED = "An error occured: more items were loaded, need restart.";

const restoreLocation = MockHelper.snapshotLocation();
const dialogPrototype = HTMLDialogElement.prototype;
const { showModal, close } = dialogPrototype;

beforeAll(() => { loadPage(); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, "log").mockImplementation(() => {});
    // jsdom has the element, not its methods.
    dialogPrototype.showModal = function () { this.open = true; };
    dialogPrototype.close = function () { this.open = false; };
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_showMarketTools", "true");
    sessionStorage.setItem("HHAuto_Temp_autoLoop", "true");
    MockHelper.mockHeroLevel(321);
    (unsafeWindow.shared!.Hero!.infos as { class?: number }).class = 3;
    soldIds = [];
    loadPage();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    dialogPrototype.showModal = showModal;
    dialogPrototype.close = close;
    document.body.innerHTML = "";
    restoreLocation();
});

describe("The sell dialog", () => {
    beforeEach(() => { showArmorTab([rare(1), rare(2), { id: 3, rarity: "mythic" }]); });

    it("opens with the stored amounts, the count and the table, without the sale", () => {
        store({ maxItems: "300", sellNumber: 25 });
        openDialog();
        expect(dialog().open).toBe(true);
        expect($("#menuSellMaxItems").val()).toBe("300");
        expect($("#menuSellNumber").val()).toBe("25");
        expect($("#menuSellCurrentCount").text()).toBe("2");
        expect($("#menuSellList .tItems")).toHaveLength(1);
        expect(isShown("menuSellHide")).toBe(false);
        expect(isShown("menuSoldHide")).toBe(false);
        expect(document.activeElement!.id).toBe("menuSellMaxItems");
    });

    it("shows its fields red against digits, the amount to load also takes 'all'", () => {
        openDialog();
        expect($("#menuSellNumber").attr("pattern")).toBe("[0-9]+");
        expect($("#menuSellMaxItems").attr("pattern")).toBe("[Aa][Ll][Ll]|[0-9]+");
    });

    it("has its texts and tooltips", () => {
        openDialog();
        expect($("#menuSell").text()).toBe("Sell");
        expect($("#menuSell").prev().text()).toBe("Allow to sell items.");
        expect($("#menuSellLoad").text()).toBe("Load");
        expect($("#menuSellCancel").text()).toBe("Cancel");
        expect($("#menuSellStopButton").text()).toBe("Stop");
    });

    it.each(["menuSellCancel", "SellDialogClose"])("closes with %s and forgets which legendary pieces may go", (id) => {
        openDialog();
        $("#piece1").attr("canBeSold", "");
        $("#" + id).trigger("click");
        expect(dialog().open).toBe(false);
        expect(markedIds()).toEqual([]);
    });

    it("keeps the amount to sell once it is changed, if it is a whole number", () => {
        openDialog();
        $("#menuSellNumber").val("12").trigger("change");
        expect(readStored().sellNumber).toBe(12);
        $("#menuSellNumber").val("1.5").trigger("change");
        $("#menuSellNumber").val("many").trigger("change");
        $("#menuSellNumber").val("-1").trigger("change");
        expect(readStored().sellNumber).toBe(12);
    });

    it("is not sent by Enter in the amount to sell", () => {
        openDialog();
        const enter = $.Event("keydown", { key: "Enter" });
        $("#menuSellNumber").trigger(enter);
        expect(enter.isDefaultPrevented()).toBe(true);
        const digit = $.Event("keydown", { key: "1" });
        $("#menuSellNumber").trigger(digit);
        expect(digit.isDefaultPrevented()).toBe(false);
    });

    it("says so in a browser without dialogs", () => {
        const alert = jest.spyOn(window, "alert").mockImplementation(() => {});
        (dialogPrototype as { showModal?: unknown }).showModal = undefined;
        openDialog();
        expect(alert).toHaveBeenCalledWith("The <dialog> API is not supported by this browser");
        expect(dialog().open).toBe(false);
    });
});

describe("The sale", () => {
    it("selects and sells one piece after the other up to the amount", () => {
        showArmorTab([rare(1), rare(2), rare(3)]);
        openDialog();
        sell("2");
        expect(soldCount()).toBe("0/2");
        expect(isShown("menuSoldHide")).toBe(true);
        expect(isShown("menuSellHide")).toBe(false);
        expect(autoLoop()).toBe("false");
        expect(readStored().sellNumber).toBe(2);
        pass(STEP_MS);
        expect(soldIds).toEqual([1]);
        expect(soldCount()).toBe("1/2");
        expect($("#menuSellCurrentCount").text()).toBe("2");
        pass(4 * STEP_MS);
        expect(soldIds).toEqual([1, 2]);
        expect(soldCount()).toBe("2/2");
        expect(message()).toBe(REACHED);
        expect(isShown("menuSellHide")).toBe(true);
        expect($("#menuSellList [menuSellFilter='c:8;t:1;r:rare']").text()).toBe("1/1");
        expect(autoLoop()).toBe("true");
    });

    it("waits 0.3 to 0.7 s before each step", () => {
        showArmorTab([rare(1), rare(2)]);
        openDialog();
        sell("2");
        expect($("#piece1").hasClass("selected")).toBe(true);
        pass(299);
        expect(soldIds).toEqual([]);
        pass(401);
        expect(soldIds).toEqual([1]);
    });

    it("begins with the piece the player has selected", () => {
        showArmorTab([rare(1), rare(2)]);
        openDialog();
        select(2);
        sell("1");
        expect(soldIds).toEqual([2]);
    });

    it("leaves locked and mythic pieces and ends when nothing else is left", () => {
        store({ lockOverrides: { 2: true } });
        showArmorTab([{ id: 4, rarity: "mythic" }, rare(1), rare(2), { id: 3, rarity: "epic" }]);
        openDialog();
        sell("10");
        pass(10 * STEP_MS);
        expect(soldIds).toEqual([1, 3]);
        expect(message()).toBe(NO_MORE);
        expect(autoLoop()).toBe("true");
    });

    it.each(["0", "many", "-1", ""])("does not start with the amount '%s'", (amount) => {
        showArmorTab([rare(1)]);
        openDialog();
        sell(amount);
        pass(5 * STEP_MS);
        expect(soldIds).toEqual([]);
        expect(isShown("menuSoldHide")).toBe(false);
        expect(autoLoop()).toBe("true");
    });

    it("ends without a message when the dialog is closed", () => {
        showArmorTab([rare(1), rare(2)]);
        openDialog();
        sell("2");
        $("#menuSellCancel").trigger("click");
        pass(5 * STEP_MS);
        expect(soldIds).toEqual([]);
        expect(message()).toBe("");
        expect(autoLoop()).toBe("true");
    });

    it("ends without a message when the armor is no longer shown", () => {
        showArmorTab([rare(1), rare(2)]);
        openDialog();
        sell("2");
        $("#player-inventory").attr("class", "booster");
        pass(5 * STEP_MS);
        expect(soldIds).toEqual([]);
        expect(message()).toBe("");
        expect(autoLoop()).toBe("true");
    });

    it("ends when the market has loaded more pieces meanwhile", () => {
        showArmorTab([rare(1), rare(2)]);
        openDialog();
        sell("2");
        $("#player-inventory").append(slot(rare(3)));
        pass(5 * STEP_MS);
        expect(soldIds).toEqual([]);
        expect(message()).toBe(LOADED);
        expect(autoLoop()).toBe("true");
    });
});

describe("The auto-loop after the sale", () => {
    const INTERVAL_MS = 1000;
    let ticks: number;
    let startTick: () => void;

    /** A loop that schedules its next tick at its end while the switch is on, as autoLoop() does. */
    beforeEach(() => {
        const { kickAutoLoop, setAutoLoopKick } =
            require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
        ticks = 0;
        sessionStorage.setItem("HHAuto_Temp_autoLoopTimeMili", String(INTERVAL_MS));
        setAutoLoopKick(() => {
            ticks++;
            if (autoLoop() === "true") kickAutoLoop(INTERVAL_MS);
        });
        startTick = () => kickAutoLoop(INTERVAL_MS);
        showArmorTab([rare(1), rare(2), rare(3)]);
        openDialog();
    });

    it("goes on when its last tick ended during the sale", async () => {
        startTick();
        sell("3");
        await jest.advanceTimersByTimeAsync(10 * STEP_MS);
        expect(soldIds).toEqual([1, 2, 3]);
        const ticksBefore = ticks;
        await jest.advanceTimersByTimeAsync(5 * INTERVAL_MS);
        expect(ticks - ticksBefore).toBe(5);
    });

    it("does not run twice when a tick is still scheduled at the end", async () => {
        startTick();
        sell("3");
        $("#menuSellCancel").trigger("click");
        await jest.advanceTimersByTimeAsync(STEP_MS);
        expect(autoLoop()).toBe("true");
        expect(ticks).toBe(0);
        await jest.advanceTimersByTimeAsync(5 * INTERVAL_MS);
        expect(ticks).toBe(5);
    });
});

describe("Legendary pieces", () => {
    it("are sold after all others", () => {
        showArmorTab([{ id: 1, rarity: "legendary" }, rare(2)]);
        openDialog();
        sell("2");
        pass(8 * STEP_MS);
        expect(soldIds).toEqual([2, 1]);
    });

    it("of a set are kept when they are the best of their slot type", () => {
        // The hero is of class 3: EQ-LE-06 and EQ-LE-03 by carac3, 05 by chance, 04 by endurance.
        showArmorTab([
            setPiece(1, "EQ-LE-06", 1, { carac3: 10, carac1: 99 }),
            setPiece(2, "EQ-LE-06", 1, { carac3: 20 }),
            setPiece(3, "EQ-LE-06", 2, { carac3: 5 }),
            setPiece(4, "EQ-LE-05", 1, { chance: 30, carac3: 1 }),
            setPiece(5, "EQ-LE-05", 1, { chance: 20, carac3: 99 }),
            setPiece(6, "EQ-LE-04", 6, { endurance: 7 }),
            setPiece(7, "EQ-LE-04", 6, { endurance: 7 }),
            setPiece(8, "EQ-LE-03", 1, { carac3: 1 }),
            setPiece(9, "EQ-LE-01", 1, { carac3: 500 }),
        ]);
        openDialog();
        sell("50");
        pass(1);
        // Of equal pieces the first is kept; the set of another class is none to keep.
        expect(markedIds()).toEqual([1, 5, 7, 9]);
        pass(20 * STEP_MS);
        expect(soldIds).toEqual([1, 5, 7, 9]);
        expect(message()).toBe(NO_MORE);
        expect(autoLoop()).toBe("true");
    });

    it("follow the class shown on the page when the game does not name one", () => {
        delete (unsafeWindow.shared!.Hero!.infos as { class?: number }).class;
        showArmorTab([
            setPiece(1, "EQ-LE-02", 1, { carac2: 10 }),
            setPiece(2, "EQ-LE-02", 1, { carac2: 20 }),
            setPiece(3, "EQ-LE-03", 1, { carac3: 20 }),
        ]);
        openDialog();
        sell("50");
        pass(10 * STEP_MS);
        expect(soldIds).toEqual([1, 3]);
    });

    // BEFUNDE: the market was measured with id_equip inside item and subtype inside skin.
    it("are all sold when their set stands inside item", () => {
        const nested = (id: number, carac3: number): Piece => ({ id, rarity: "legendary", data: {
            carac3, item: { id_equip: "EQ-LE-06", rarity: "legendary", name_add: 8 }, skin: { subtype: 1 },
        } });
        showArmorTab([nested(1, 10), nested(2, 20)]);
        openDialog();
        sell("50");
        pass(10 * STEP_MS);
        expect(soldIds).toEqual([1, 2]);
        expect(message()).toBe(NO_MORE);
    });

    it("without readable data stay", () => {
        showArmorTab([setPiece(1, "EQ-LE-06", 1, { carac3: 10 }), rare(2)]);
        $("#piece1").attr("data-d", "no json");
        openDialog();
        sell("50");
        pass(8 * STEP_MS);
        expect(soldIds).toEqual([2]);
        expect(message()).toBe(NO_MORE);
    });

    it("that are kept, selected and the only ones left end the sale", () => {
        showArmorTab([setPiece(1, "EQ-LE-06", 1, { carac3: 10 })]);
        openDialog();
        select(1);
        sell("1");
        pass(2 * STEP_MS);
        expect(soldIds).toEqual([]);
        expect(message()).toBe(NO_MORE);
        expect(isShown("menuSellHide")).toBe(true);
        expect(autoLoop()).toBe("true");
    });

    it("that may go are sold when the only one left is selected", () => {
        showArmorTab([setPiece(1, "EQ-LE-01", 1, { carac3: 10 })]);
        openDialog();
        select(1);
        sell("1");
        pass(4 * STEP_MS);
        expect(soldIds).toEqual([1]);
    });
});
