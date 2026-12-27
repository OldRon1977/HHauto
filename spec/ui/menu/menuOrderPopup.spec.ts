import { HHAuto_inputPattern } from "../../../src/config/InputPattern";
import { isDisplayedHHPopUp } from "../../../src/ui/HHPopup";
import { getTextForUI } from "../../../src/ui/i18n/getTextForUI";
import { showMenuOrder } from "../../../src/ui/menu/menuOrderPopup";
import { setMenuPorts } from "../../../src/ui/menu/MenuPorts";
import { applyMenuDensity, applyMenuLayout, buildTabbedBody, initMenuTabs } from "../../../src/ui/menu/MenuTabs";
import { buildTestPorts } from "./menuTestPorts";

const ORDER_KEY = "HHAuto_Temp_menuOrder";
const DEFAULT_ORDER = ["global", "display", "daily", "adventure", "season", "leagues", "champions",
    "labyrinth", "shop", "events", "harem"];
// "display" moved up by one.
const DISPLAY_FIRST = ["display", "global", ...DEFAULT_ORDER.slice(2)];

let logged: string[];
const wasLogged = (text: string) => logged.some((line) => line.endsWith(":" + text));

const attributes = (selector: string, name: string) =>
    Array.from(document.querySelectorAll(selector)).map((el) => el.getAttribute(name));
const rowIds = () => attributes("#menuOrderList .menuOrderRow", "data-area-id");
const tabIds = () => attributes("#sMenuTabs .menuTab", "data-tab");
const paneIds = () => attributes("#sMenuPanes .menuPane", "data-pane");
const row = (id: string) => document.querySelector(`.menuOrderRow[data-area-id="${id}"]`) as HTMLElement;
const up = (id: string) => $(row(id)).find(".menuOrderUp").trigger("click");
const down = (id: string) => $(row(id)).find(".menuOrderDown").trigger("click");
const storedOrder = () => JSON.parse(localStorage.getItem(ORDER_KEY) ?? "null") as unknown;

// jsdom has no DragEvent: the parts the popup reads are given by the test.
function fire(id: string, type: string, parts: object): void {
    const originalEvent = { preventDefault: () => undefined, ...parts };
    $(row(id)).trigger($.Event(type, { originalEvent } as object));
}

function showMenu(): void {
    document.body.innerHTML = `<div id="sMenu">${buildTabbedBody(HHAuto_inputPattern, false)}</div>`;
}

/** What maskInactiveMenus() does with an area this game does not have. */
function hideArea(id: string): void {
    document.querySelectorAll<HTMLElement>(`.menuPane[data-pane="${id}"] .menuGroup`)
        .forEach((group) => { group.style.display = "none"; });
    initMenuTabs();
}

describe("the Menu Order popup", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        logged = [];
        jest.spyOn(console, "log").mockImplementation((line: string) => { logged.push(line); });
        setMenuPorts(buildTestPorts({ getTextForUI }));
        showMenu();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        document.body.innerHTML = "";
    });

    it("only writes a log line without the menu", () => {
        document.body.innerHTML = "";
        showMenuOrder();
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(wasLogged("Menu order: the settings menu is not built yet.")).toBe(true);
    });

    it("lists the areas as the menu names them", () => {
        showMenuOrder();
        expect(isDisplayedHHPopUp()).toBe("menuOrderPopup");
        expect(rowIds()).toEqual(DEFAULT_ORDER);
        const nameInMenu = document.querySelector('.menuTab[data-tab="shop"] .menuTabName')!.textContent as string;
        expect(nameInMenu).not.toBe("");
        expect(row("shop").textContent).toContain("🛒 " + nameInMenu);
    });

    it("saves the new order and moves tabs and panes at once", () => {
        showMenuOrder();
        up("display");
        // Nothing moves before the player saves.
        expect(tabIds()).toEqual(DEFAULT_ORDER);
        $("#menuOrderSave").trigger("click");
        expect(storedOrder()).toEqual(DISPLAY_FIRST);
        expect(tabIds()).toEqual(DISPLAY_FIRST);
        expect(paneIds()).toEqual(DISPLAY_FIRST);
        expect(wasLogged("Menu order saved.")).toBe(true);
        expect(isDisplayedHHPopUp()).toBe(false);

        // The next page load builds the menu in this order.
        showMenu();
        expect(tabIds()).toEqual(DISPLAY_FIRST);
    });

    it("leaves the outermost rows where they are", () => {
        showMenuOrder();
        up("global");
        down("harem");
        expect(rowIds()).toEqual(DEFAULT_ORDER);
    });

    it("moves a dragged row behind or before the row under the pointer", () => {
        showMenuOrder();
        // The row under the pointer reaches from 100 to 120.
        jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 100, height: 20 } as DOMRect);
        fire("global", "dragstart", {});
        fire("display", "dragover", { clientY: 111 });
        expect(rowIds()).toEqual(DISPLAY_FIRST);
        fire("display", "dragover", { clientY: 109 });
        expect(rowIds()).toEqual(DEFAULT_ORDER);
        fire("display", "drop", {});
        fire("display", "dragover", { clientY: 111 });
        expect(rowIds()).toEqual(DEFAULT_ORDER);
    });

    it("does not list a hidden area, but stores it at its default place", () => {
        hideArea("labyrinth");
        showMenuOrder();
        expect(rowIds()).toEqual(DEFAULT_ORDER.filter((id) => id !== "labyrinth"));
        up("display");
        $("#menuOrderSave").trigger("click");
        expect(storedOrder()).toEqual(DISPLAY_FIRST);
    });

    it("stores nothing for the default order", () => {
        localStorage.setItem(ORDER_KEY, JSON.stringify(DISPLAY_FIRST));
        showMenu();
        showMenuOrder();
        down("display");
        $("#menuOrderSave").trigger("click");
        expect(localStorage.getItem(ORDER_KEY)).toBeNull();
        expect(tabIds()).toEqual(DEFAULT_ORDER);
    });

    it("restores the default order", () => {
        localStorage.setItem(ORDER_KEY, JSON.stringify(DISPLAY_FIRST));
        showMenu();
        showMenuOrder();
        $("#menuOrderReset").trigger("click");
        expect(localStorage.getItem(ORDER_KEY)).toBeNull();
        expect(tabIds()).toEqual(DEFAULT_ORDER);
        expect(paneIds()).toEqual(DEFAULT_ORDER);
        expect(wasLogged("Menu order reset to default.")).toBe(true);
        expect(isDisplayedHHPopUp()).toBe(false);
    });

    it("changes nothing on Cancel", () => {
        showMenuOrder();
        up("display");
        $("#menuOrderCancel").trigger("click");
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(localStorage.getItem(ORDER_KEY)).toBeNull();
        expect(tabIds()).toEqual(DEFAULT_ORDER);
    });
});

describe("the layout of the menu", () => {
    const menuClasses = () => Array.from(document.getElementById("sMenu")!.classList);

    beforeEach(() => {
        setMenuPorts(buildTestPorts());
        showMenu();
    });

    it("switches to one list and to dense rows and back", () => {
        applyMenuLayout(true);
        applyMenuDensity(true);
        expect(menuClasses()).toEqual(["menuStacked", "menuCompact"]);
        applyMenuLayout(false);
        applyMenuDensity(false);
        expect(menuClasses()).toEqual([]);
    });
});
