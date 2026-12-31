/**
 * An exported file carries null for every setting the player never touched.
 * Loading it used to assign that null straight to web storage, which turns it
 * into the text "null"; a list read from it came back as null, and the next
 * .includes() threw (#1846).
 *
 * These tests assert that the key is not written at all, not that it avoids
 * the text "null": the Storage of the tests does not turn values into texts as
 * a real browser does.
 */
// Declares the list below; only declared values are exported.
import "../../src/features/pathOfAttraction/state";
import "../../src/app/stateSetup";
import { stateRegistry } from "../../src/core/state/stateRegistry";
import { _resetPageNavigationServiceForTests } from "../../src/game/PageNavigationService";
import { isDisplayedHHPopUp } from "../../src/ui/HHPopup";
import { loadSettings, saveSettingsFile, showSettingsFileLoader } from "../../src/ui/settingsFile";

const LIST_KEY = "HHAuto_Setting_autoPoACollectablesList";
const TIMER_KEY = "HHAuto_Setting_collectAllTimer";
// The reload is scheduled with a timer that never runs here.
const isReloadScheduled = () => jest.getTimerCount() > 0;
const errorLine = () => document.getElementById("LoadConfError")!;

beforeEach(() => {
    jest.useFakeTimers();
    _resetPageNavigationServiceForTests();
    document.body.innerHTML = "";
    localStorage.clear();
    sessionStorage.clear();
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

describe("loading a settings file", () => {
    it("does not create a key for a setting that is null in the file", () => {
        loadSettings(JSON.stringify({ ["localStorage." + LIST_KEY]: null }));
        expect(Object.keys(localStorage)).not.toContain(LIST_KEY);
    });

    it("leaves an existing value alone when the file carries null for it", () => {
        localStorage.setItem(LIST_KEY, '["girl"]');
        loadSettings(JSON.stringify({ ["localStorage." + LIST_KEY]: null }));
        expect(localStorage.getItem(LIST_KEY)).toBe('["girl"]');
    });

    it("stores the values where the file says and reloads", () => {
        loadSettings(JSON.stringify({
            ["localStorage." + LIST_KEY]: '["energy_fight"]',
            ["sessionStorage." + TIMER_KEY]: "6",
        }));
        expect(localStorage.getItem(LIST_KEY)).toBe('["energy_fight"]');
        expect(sessionStorage.getItem(TIMER_KEY)).toBe("6");
        expect(localStorage.getItem(TIMER_KEY)).toBeNull();
        expect(isReloadScheduled()).toBe(true);
    });

    it("writes no setting for a file in which all are null", () => {
        const settings = Object.keys(stateRegistry).filter(key => stateRegistry[key].HHType === "Setting");
        expect(settings.length).toBeGreaterThan(50);
        loadSettings(JSON.stringify(Object.fromEntries(settings.map(key => ["localStorage." + key, null]))));
        expect(Object.keys(localStorage).filter(key => key.startsWith("HHAuto_Setting_"))).toEqual([]);
    });

    it("reports a broken file, writes nothing and does not reload", () => {
        showSettingsFileLoader();
        loadSettings("{not json");
        expect(errorLine().innerText).toBe("Selected file broken!");
        expect(localStorage.length).toBe(0);
        expect(isReloadScheduled()).toBe(false);
    });
});

describe("the popup for the file", () => {
    it("has the class by which the menu knows it", () => {
        showSettingsFileLoader();
        expect(isDisplayedHHPopUp()).toBe("loadConfig");
    });

    it("loads the file the player selects", async () => {
        jest.useRealTimers();
        showSettingsFileLoader();
        const input = document.getElementById("myfile") as HTMLInputElement;
        const file = new File(["{not json"], "settings.json");
        Object.defineProperty(input, "files", { value: [file] });
        const loaded = new Promise(resolve => {
            const readAsText = FileReader.prototype.readAsText;
            jest.spyOn(FileReader.prototype, "readAsText").mockImplementation(function (this: FileReader, blob: Blob) {
                this.addEventListener("loadend", resolve);
                readAsText.call(this, blob);
            });
        });
        input.dispatchEvent(new Event("change"));
        await loaded;
        expect(errorLine().innerText).toBe("Selected file broken!");
    });

    it("clears the error and waits when no file is selected", () => {
        showSettingsFileLoader();
        errorLine().innerText = "Selected file broken!";
        document.getElementById("myfile")!.dispatchEvent(new Event("change"));
        expect(errorLine().innerText).toBe(" ");
        expect(isReloadScheduled()).toBe(false);
    });
});

it("saving offers the settings as a JSON file", async () => {
    jest.setSystemTime(1_700_000_000_000);
    localStorage.setItem(LIST_KEY, '["gems"]');
    let content: Blob | undefined;
    // jsdom has no createObjectURL.
    URL.createObjectURL = jest.fn((blob: Blob) => { content = blob; return "blob:settings"; });
    let fileName = "";
    jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
        fileName = this.download;
    });

    saveSettingsFile();

    expect(fileName).toBe("HH_SaveSettings_1700000000000.json");
    expect(content!.type).toBe("application/json");
    jest.useRealTimers();
    const text = await new Promise<string>(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsText(content!);
    });
    expect(JSON.parse(text)["localStorage." + LIST_KEY]).toBe('["gems"]');
});
