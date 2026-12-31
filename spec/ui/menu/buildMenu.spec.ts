import "../../../src/app/stateSetup";
import "../../../src/features/troll/state";
import { setBlockOrderSource } from "../../../src/ui/blockOrderPopup";
import { isDisplayedHHPopUp } from "../../../src/ui/HHPopup";
import { addMenu, bindMenuPopups, bindMenuTools, fillMenu } from "../../../src/ui/menu/buildMenu";
import { MockHelper } from "../../testHelpers/MockHelpers";

const LABYRINTH = { difficulties: { EASY: "0", NORMAL: "1", HARD: "2" }, pathStrategies: ["off"] };
const PENTA_DRILL = { rarities: ["any"], levels: ["low"] };

const page = window as unknown as Record<string, unknown>;
const gm = GM as unknown as { info?: unknown };
const byId = (id: string) => document.getElementById(id) as HTMLInputElement;
const click = (id: string) => byId(id).click();
const flip = (id: string, isOn: boolean) => {
    byId(id).checked = isOn;
    byId(id).dispatchEvent(new Event("change"));
};

function setWorld(world: number, choices: number): void {
    unsafeWindow.shared!.Hero!.infos.questing = { id_world: world, choices_adventure: choices } as never;
}

function buildMenu(): void {
    addMenu({ autoTrollThreshold: "[0-7]" });
    fillMenu(LABYRINTH, PENTA_DRILL);
    bindMenuTools();
    bindMenuPopups();
}

/** The ids of the main trolls in the menu, without "latest troll" (0). */
function mainTrollIds(): number[] {
    return Array.from(byId("autoTrollSelector").querySelectorAll("option"))
        .filter((option) => !option.disabled)
        .map((option) => Number(option.value))
        .filter((id) => id > 0 && id < 20);
}

describe("the settings menu on the page", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.spyOn(console, "log").mockImplementation(() => undefined);
        localStorage.clear();
        sessionStorage.clear();
        gm.info = { script: { version: "2.0.0" } };
        page.GM_info = gm.info;
        MockHelper.mockDomain("www.hentaiheroes.com", "/shop.html");
        MockHelper.mockPage("shop", `<div id="contains_all"><nav></nav></div>`);
        MockHelper.mockGameGlobals({ heroLevel: 500 });
        setWorld(4, 0);
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete gm.info;
        delete page.GM_info;
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("gives a field the pattern of the account, and the others their own", () => {
        buildMenu();
        expect(byId("autoTrollThreshold").getAttribute("pattern")).toBe("[0-7]");
        expect(byId("autoTrollRunThreshold").getAttribute("pattern")).toBe("(20|[1]?[0-9])");
    });

    describe("lists the main trolls", () => {
        it("up to the one of the world the player is in", () => {
            buildMenu();
            expect(mainTrollIds()).toEqual([1, 2, 3]);
        });

        it("up to the one of the main world during a side adventure", () => {
            localStorage.setItem("HHAuto_Temp_MainWorld", "6");
            setWorld(14, 1);
            buildMenu();
            expect(mainTrollIds()).toEqual([1, 2, 3, 4, 5]);
        });

        it("all of them during a side adventure when the main world is not known", () => {
            setWorld(14, 1);
            buildMenu();
            expect(mainTrollIds()).toEqual(Array.from({ length: 19 }, (_, index) => index + 1));
        });
    });

    it("shows the stored values and choices", () => {
        MockHelper.mockSetting("autoTrollBattle", "true");
        MockHelper.mockSetting("autoTrollSelectedIndex", "2");
        MockHelper.mockSetting("menuCompact", "true");
        buildMenu();
        expect(byId("autoTrollBattle").checked).toBe(true);
        expect(byId("autoTrollSelector").value).toBe("2");
        expect(byId("sMenu").classList.contains("menuCompact")).toBe(true);
    });

    it.each([
        { button: "loadConfig", popup: "loadConfig" },
        { button: "DebugMenu", popup: "DebugMenu" },
        { button: "settingsSurvey", popup: "settingsSurvey" },
        { button: "menuOrder", popup: "menuOrderPopup" },
        { button: "blockOrder", popup: "pipelineOrderPopup" },
    ])("opens the popup $popup", ({ button, popup }) => {
        setBlockOrderSource(() => ({ registry: {}, defaultOrder: [] }));
        buildMenu();
        click(button);
        expect(isDisplayedHHPopUp()).toBe(popup);
    });

    it.each([
        { button: "git", address: "https://github.com/OldRon1977/HHauto/wiki" },
        { button: "ReportBugs", address: "https://github.com/OldRon1977/HHauto/issues?q=is%3Aissue+is%3Aopen+sort%3Aupdated-desc" },
    ])("opens the address of $button", ({ button, address }) => {
        const open = jest.spyOn(window, "open").mockReturnValue(null);
        buildMenu();
        click(button);
        expect(open.mock.calls).toEqual([[address]]);
    });

    it("saves as defaults what stands in the menu, also when it is not stored yet", () => {
        buildMenu();
        byId("autoTrollThreshold").value = "7";
        click("saveDefaults");
        const defaults = JSON.parse(localStorage.getItem("HHAuto_Setting_saveDefaults")!) as Record<string, string>;
        expect(defaults["HHAuto_Setting_autoTrollThreshold"]).toBe("7");
    });

    it.each([
        { id: "menuCompact", className: "menuCompact" },
        { id: "menuSingleColumn", className: "menuStacked" },
    ])("changes the layout with $id at once", ({ id, className }) => {
        buildMenu();
        const hasClass = () => byId("sMenu").classList.contains(className);
        flip(id, true);
        expect(hasClass()).toBe(true);
        // The localStorage of the tests keeps a boolean as a boolean.
        expect(String(localStorage.getItem(`HHAuto_Setting_${id}`))).toBe("true");
        flip(id, false);
        expect(hasClass()).toBe(false);
    });
});
