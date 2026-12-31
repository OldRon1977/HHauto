import { logHHAuto } from "../../../src/core/log/log";
import { clearLog, readLogText } from "../../../src/core/log/logStore";
import { defineState } from "../../../src/core/state/defineState";
import { playerDefaults } from "../../../src/core/state/playerDefaults";
import { stateRegistry } from "../../../src/core/state/stateRegistry";
import { textType } from "../../../src/core/state/stateTypes";
import {
    deleteAllValues, deleteTempValues, exportAllValues, exportSettings, savePlayerDefaults,
} from "../../../src/core/state/storedValues";

const COLOR = "HHAuto_Setting_storedValuesSpecColor";
const SIZE = "HHAuto_Setting_storedValuesSpecSize";
const COUNT = "HHAuto_Temp_storedValuesSpecCount";
const SPENDING = "HHAuto_Setting_storedValuesSpecSpending";
const LOG = "HHAuto_Temp_Logging";
const PER_TAB = "HHAuto_Setting_settPerTab";

beforeAll(() => {
    defineState({ key: "Setting_storedValuesSpecColor", kind: "setting", type: textType, default: "red" });
    defineState({ key: "Setting_storedValuesSpecSize", kind: "setting", type: textType });
    defineState({ key: "Temp_storedValuesSpecCount", kind: "persistent", type: textType, default: "0" });
    defineState({ key: "Setting_storedValuesSpecSpending", kind: "setting", type: textType, default: "false", isSpending: true });
    defineState({ key: "Temp_Logging", kind: "session", type: textType });
});

afterAll(() => {
    [COLOR, SIZE, COUNT, SPENDING, LOG].forEach(key => { delete stateRegistry[key]; });
});

beforeEach(() => {
    clearLog();
    localStorage.clear();
    sessionStorage.clear();
});

describe("the exported values", () => {
    it("carry the storage in their name and null for what was never written", () => {
        localStorage.setItem(COLOR, "blue");
        const exported = exportSettings();
        expect(exported["localStorage." + COLOR]).toBe("blue");
        expect(exported["localStorage." + SIZE]).toBeNull();
    });

    it("name the storage of this tab when the settings are kept per tab", () => {
        localStorage.setItem(PER_TAB, "true");
        sessionStorage.setItem(COLOR, "blue");
        const exported = exportSettings();
        expect(exported["localStorage." + PER_TAB]).toBe("true");
        expect(exported["sessionStorage." + COLOR]).toBe("blue");
    });

    it("hold the temporary values only when all are asked for", () => {
        localStorage.setItem(COUNT, "7");
        expect(exportSettings()).not.toHaveProperty(["localStorage." + COUNT]);
        expect(exportAllValues()["localStorage." + COUNT]).toBe("7");
    });

    it("hold the log once, as an object", () => {
        logHHAuto("a line for the export");
        const exported = exportAllValues();
        expect(Object.values(exported[LOG] as Record<string, string>)).toContain("a line for the export");
        expect(Object.keys(exported).filter(name => name.endsWith("Temp_Logging"))).toEqual([LOG]);
        expect(Object.keys(exportSettings()).filter(name => name.endsWith("Temp_Logging"))).toEqual([]);
    });
});

describe("the player's own defaults", () => {
    it("are the settings that differ from the declared default, without the old ones", () => {
        localStorage.setItem(COLOR, "blue");
        localStorage.setItem(COUNT, "7");
        playerDefaults.write({ [COLOR]: "green" });
        savePlayerDefaults();
        const saved = playerDefaults.read()!;
        expect(saved[COLOR]).toBe("blue");
        expect(saved[SIZE]).toBeNull();
        expect(saved).not.toHaveProperty(COUNT);
        expect(saved).not.toHaveProperty(playerDefaults.key);
    });

    it("leave out a setting that stands at its declared default", () => {
        localStorage.setItem(COLOR, "red");
        savePlayerDefaults();
        expect(playerDefaults.read()).not.toHaveProperty(COLOR);
    });
});

describe("deleting", () => {
    beforeEach(() => {
        localStorage.setItem(COLOR, "blue");
        localStorage.setItem(COUNT, "7");
        localStorage.setItem("value_of_the_game", "1");
        sessionStorage.setItem(LOG, "old log");
    });

    it("all values spares the log and what belongs to the game", () => {
        logHHAuto("before the deletion");
        deleteAllValues();
        expect(localStorage.getItem(COLOR)).toBeNull();
        expect(localStorage.getItem(COUNT)).toBeNull();
        expect(localStorage.getItem("value_of_the_game")).toBe("1");
        expect(sessionStorage.getItem(LOG)).toBe("old log");
        expect(readLogText()).toContain("before the deletion");
    });

    it("the temporary ones puts their defaults back and keeps the settings", () => {
        deleteTempValues();
        expect(localStorage.getItem(COUNT)).toBe("0");
        expect(localStorage.getItem(COLOR)).toBe("blue");
        // Never written and without a default: not there, and not the text "null".
        expect(Object.keys(localStorage)).not.toContain(SIZE);
    });

    it("the temporary ones keeps the settings of this tab in this tab", () => {
        localStorage.setItem(PER_TAB, "true");
        sessionStorage.setItem(COLOR, "green");
        deleteTempValues();
        expect(localStorage.getItem(PER_TAB)).toBe("true");
        expect(sessionStorage.getItem(COLOR)).toBe("green");
    });

    it("the temporary ones keeps the settings outside this tab for the day the switch goes off", () => {
        localStorage.setItem(PER_TAB, "true");
        sessionStorage.setItem(COLOR, "green");
        deleteTempValues();
        expect(localStorage.getItem(COLOR)).toBe("blue");
    });

    it("the temporary ones keeps a spending setting that reads as off while spending is off", () => {
        localStorage.setItem(SPENDING, "true");
        deleteTempValues();
        expect(localStorage.getItem(SPENDING)).toBe("true");
    });

    it("the temporary ones spares the log of an older version", () => {
        deleteTempValues();
        expect(sessionStorage.getItem(LOG)).toBe("old log");
    });
});
