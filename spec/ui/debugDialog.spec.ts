// Declares the list below, so that it counts as a stored setting.
import "../../src/features/pathOfAttraction/state";
import "../../src/config/HHStoredVars";
import { setTimers, Timers } from "../../src/core/timers/timers";
import { _resetPageNavigationServiceForTests } from "../../src/game/PageNavigationService";
import { showDebugDialog } from "../../src/ui/debugDialog";
import { isDisplayedHHPopUp } from "../../src/ui/HHPopup";

const NOW = 1_700_000_000_000;
const SETTING_KEY = "HHAuto_Setting_autoPoACollectablesList";
const TEMP_KEY = "HHAuto_Temp_Timers";

const globals = window as unknown as { GM_info?: unknown };
const savedInfo = globals.GM_info;
const savedCreateObjectURL = URL.createObjectURL;

const element = (id: string) => document.getElementById(id)!;
const selector = () => element("timerResetSelector") as HTMLSelectElement;
const optionTexts = () => Array.from(selector().options, option => option.text);
const timeLeft = () => element("timerLeftTime").textContent;
const choose = (index: number) => {
    selector().selectedIndex = index;
    selector().dispatchEvent(new Event("change", { bubbles: true }));
};
// The reload is scheduled with a timer that never runs here.
const isReloadScheduled = () => jest.getTimerCount() > 0;

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    _resetPageNavigationServiceForTests();
    globals.GM_info = { script: { version: "9.9.9" }, scriptHandler: "TestMonkey", version: "1.2.3" };
    document.body.innerHTML = '<div id="sMenu"></div>';
    localStorage.clear();
    sessionStorage.clear();
    setTimers({ nextLeaguesTime: NOW + 90_000, nextSeasonTime: NOW + 5_000 });
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    globals.GM_info = savedInfo;
    URL.createObjectURL = savedCreateObjectURL;
});

describe("the debug dialog", () => {
    it("opens with the version of the script and lists the timers", () => {
        showDebugDialog();
        expect(isDisplayedHHPopUp()).toBe("DebugMenu");
        expect(element("HHAutoPopupGlobalContent").textContent).toContain("HHAuto : v9.9.9");
        expect(optionTexts()).toEqual(["Select Timer", "nextLeaguesTime", "nextSeasonTime"]);
        expect(timeLeft()).toBe("No selected timer");
    });

    it("shows the time left of the chosen timer", () => {
        showDebugDialog();
        choose(1);
        expect(timeLeft()).toBe("01:30");
        choose(0);
        expect(timeLeft()).toBe("No selected timer");
    });

    it("sets the chosen timer to now, closes the popup and hides the menu", () => {
        showDebugDialog();
        choose(1);
        element("timerResetButton").click();
        expect(Timers.nextLeaguesTime).toBe(NOW);
        expect(Timers.nextSeasonTime).toBe(NOW + 5_000);
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(element("sMenu").style.display).toBe("none");
        expect(selector().selectedIndex).toBe(0);
    });

    it("does nothing on reset without a chosen timer", () => {
        showDebugDialog();
        element("timerResetButton").click();
        expect(Timers).toEqual({ nextLeaguesTime: NOW + 90_000, nextSeasonTime: NOW + 5_000 });
        expect(isDisplayedHHPopUp()).toBe("DebugMenu");
        expect(element("sMenu").style.display).toBe("");
    });

    it("says that there is no timer", () => {
        setTimers({});
        showDebugDialog();
        expect(optionTexts()).toEqual(["Select Timer", "No selected timer"]);
        choose(1);
        expect(timeLeft()).toBe("No selected timer");
        element("timerResetButton").click();
        expect(Timers).toEqual({});
        expect(isDisplayedHHPopUp()).toBe("DebugMenu");
    });

    it("works when opened a second time", () => {
        showDebugDialog();
        showDebugDialog();
        expect(optionTexts()).toEqual(["Select Timer", "nextLeaguesTime", "nextSeasonTime"]);
        choose(1);
        expect(timeLeft()).toBe("01:30");
    });

    it("deletes the temporary values, keeps the settings and reloads", () => {
        localStorage.setItem(SETTING_KEY, '["gems"]');
        sessionStorage.setItem(TEMP_KEY, "{}");
        showDebugDialog();
        element("DeleteTempVars").click();
        expect(sessionStorage.getItem(TEMP_KEY)).toBeNull();
        expect(localStorage.getItem(SETTING_KEY)).toBe('["gems"]');
        expect(isReloadScheduled()).toBe(true);
    });

    it("deletes the settings too and reloads", () => {
        localStorage.setItem(SETTING_KEY, '["gems"]');
        sessionStorage.setItem(TEMP_KEY, "{}");
        showDebugDialog();
        element("ResetAllVars").click();
        expect(sessionStorage.getItem(TEMP_KEY)).toBeNull();
        expect(localStorage.getItem(SETTING_KEY)).toBeNull();
        expect(isReloadScheduled()).toBe(true);
    });

    it("offers the debug log", () => {
        // jsdom has no createObjectURL.
        URL.createObjectURL = jest.fn(() => "blob:log");
        let fileName = "";
        jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
            fileName = this.download;
        });
        showDebugDialog();
        element("saveDebug").click();
        expect(fileName).toBe("HH_DebugLog_1700000000000.log");
    });
});
