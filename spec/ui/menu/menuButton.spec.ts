import { HHStoredVarPrefixKey, HHStoredVars } from "../../../src/config/HHStoredVars";
import { logHHAuto } from "../../../src/core/log/log";
import { setDefaults } from "../../../src/core/state/defaults";
import { getStorageItem, setStoredValue } from "../../../src/core/storage/storage";
import { isDisplayedHHPopUp } from "../../../src/ui/HHPopup";
import { addMenuButton, showActivity } from "../../../src/ui/menu/menuButton";
import { setMenuPorts } from "../../../src/ui/menu/MenuPorts";
// Declares Setting_showTooltips, the setting in the menu of this spec.
import "../../../src/ui/tooltips";
import { MockHelper } from "../../testHelpers/MockHelpers";
import { buildTestPorts } from "./menuTestPorts";

const TOOLTIPS_KEY = "HHAuto_Setting_showTooltips";
const MASTER_KEY = "HHAuto_Setting_master";

const button = () => document.getElementById("sMenuButton") as HTMLElement;
const menu = () => document.getElementById("sMenu") as HTMLElement;
const gameContent = () => document.getElementById("contains_all") as HTMLElement;
const checkbox = () => document.getElementById("showTooltips") as HTMLInputElement;

function showPage(page: string): void {
    MockHelper.mockPage(page, '<div id="contains_all"><nav><a>Game</a></nav>'
        + '<div id="sMenu" style="display: none"><div id="sMenuPanes"><div class="menuPane" data-pane="display">'
        + '<div class="menuGroup" data-block="showTooltips"><input type="checkbox" id="showTooltips"></div>'
        + '</div></div></div></div>');
}

describe("the menu button", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    let styles: string[];

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        styles = [];
        // One line for every value that gets its default.
        jest.spyOn(console, "log").mockImplementation(() => undefined);
        jest.spyOn(globalThis as unknown as { GM_addStyle: (css: string) => void }, "GM_addStyle")
            .mockImplementation((css) => { styles.push(css.replace(/\s+/g, "")); });
        MockHelper.mockDomain("www.hentaiheroes.com", "/shop.html");
        setMenuPorts(buildTestPorts({
            getStorageItem, setStoredValue, HHStoredVars, storedVarPrefix: HHStoredVarPrefixKey,
            logHHAuto, setDefaults, isDisplayedHHPopUp,
        }));
        showPage("shop");
        localStorage.setItem(MASTER_KEY, "true");
    });

    afterEach(() => {
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("stands first in the navigation, once", () => {
        addMenuButton();
        addMenuButton();
        expect(document.querySelectorAll("#sMenuButton")).toHaveLength(1);
        expect(document.querySelector("#contains_all nav")!.firstElementChild).toBe(button());
        expect(styles).toHaveLength(1);
    });

    it.each([
        { page: "home", wide: "top:65px;right:15px;", narrow: "top:55px;right:40px;" },
        { page: "shop", wide: "top:45px;right:15px;", narrow: "top:60px;right:10px;" },
    ])("has its place on the page $page", ({ page, wide, narrow }) => {
        showPage(page);
        addMenuButton();
        const [wideStyle, narrowStyle] = styles[0].split("@media");
        expect(wideStyle).toContain(wide);
        expect(narrowStyle).toContain(narrow);
    });

    it("opens the menu with the stored values and their marks", () => {
        addMenuButton();
        // Stored after the page was built, as a settings import does.
        localStorage.setItem(TOOLTIPS_KEY, "true");
        checkbox().checked = false;

        button().click();

        expect(menu().style.display).toBe("flex");
        expect(gameContent().style.zIndex).toBe("9");
        expect(checkbox().checked).toBe(true);
        expect(document.querySelector(".menuGroup")!.getAttribute("data-state")).toBe("on");
    });

    it("stores the values when it closes the menu", () => {
        localStorage.setItem(TOOLTIPS_KEY, "true");
        addMenuButton();
        button().click();
        checkbox().checked = false;

        button().click();

        expect(menu().style.display).toBe("none");
        expect(gameContent().style.zIndex).toBe("");
        expect(localStorage.getItem(TOOLTIPS_KEY)).toBe("false");
    });

    // The three colours are in spec/app/autoLoop.spec.ts, through the loop.
    it("loses its colour when the script comes to rest", () => {
        addMenuButton();
        showActivity(true);
        expect(button().style.backgroundColor).toBe("green");
        expect(button().style.backgroundImage).toBe("none");

        showActivity(false);

        expect(button().style.backgroundColor).toBe("");
        expect(button().style.backgroundImage).toBe("");
    });

    it("may be missing while the loop runs", () => {
        expect(() => showActivity(true)).not.toThrow();
    });
});
