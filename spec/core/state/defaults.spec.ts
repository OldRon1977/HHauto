import { setDefaults } from "../../../src/core/state/defaults";
import { defineState } from "../../../src/core/state/defineState";
import { playerDefaults } from "../../../src/core/state/playerDefaults";
import { stateRegistry } from "../../../src/core/state/stateRegistry";
import { textType } from "../../../src/core/state/stateTypes";

const COLOR = "HHAuto_Setting_defaultsSpecColor";
const NOTE = "HHAuto_Temp_defaultsSpecNote";
const PER_TAB = "HHAuto_Setting_settPerTab";

beforeAll(() => {
    defineState({ key: "Setting_defaultsSpecColor", kind: "setting", type: textType, default: "red", isValid: /^(red|blue|green)$/ });
    defineState({ key: "Temp_defaultsSpecNote", kind: "persistent", type: textType, isValid: /^\d+$/ });
});

afterAll(() => {
    delete stateRegistry[COLOR];
    delete stateRegistry[NOTE];
});

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
});

describe("a value with a default", () => {
    it.each([
        { title: "is created when it is missing", stored: null, force: false, expected: "red" },
        { title: "stays when it is allowed", stored: "blue", force: false, expected: "blue" },
        { title: "is reset when it is not allowed", stored: "pink", force: false, expected: "red" },
        { title: "is reset when it is empty and that is not allowed", stored: "", force: false, expected: "red" },
        { title: "is reset by force", stored: "blue", force: true, expected: "red" },
    ])("$title", ({ stored, force, expected }) => {
        if (stored !== null) localStorage.setItem(COLOR, stored);
        setDefaults(force);
        expect(localStorage.getItem(COLOR)).toBe(expected);
    });

    it.each([
        { title: "takes the player's own default first", own: "green", expected: "green" },
        { title: "takes the declared one when the player's own is not allowed", own: "pink", expected: "red" },
        { title: "takes the declared one when the player saved none", own: null, expected: "red" },
    ])("$title", ({ own, expected }) => {
        playerDefaults.write({ [COLOR]: own });
        setDefaults();
        expect(localStorage.getItem(COLOR)).toBe(expected);
    });

    it("goes to this tab when the settings are kept per tab", () => {
        localStorage.setItem(PER_TAB, "true");
        setDefaults();
        expect(sessionStorage.getItem(COLOR)).toBe("red");
        expect(localStorage.getItem(COLOR)).toBeNull();
    });

    it("goes to all tabs after a reset by force, which ends the settings per tab", () => {
        localStorage.setItem(PER_TAB, "true");
        setDefaults(true);
        expect(localStorage.getItem(PER_TAB)).toBe("false");
        expect(localStorage.getItem(COLOR)).toBe("red");
        expect(sessionStorage.getItem(COLOR)).toBeNull();
    });
});

describe("a value without a default", () => {
    it.each([
        { title: "is not created", stored: null, force: false, expected: null },
        { title: "stays when it is allowed", stored: "12", force: false, expected: "12" },
        { title: "goes when it is not allowed", stored: "soon", force: false, expected: null },
        { title: "goes by force", stored: "12", force: true, expected: null },
    ])("$title", ({ stored, force, expected }) => {
        if (stored !== null) localStorage.setItem(NOTE, stored);
        setDefaults(force);
        expect(localStorage.getItem(NOTE)).toBe(expected);
    });
});

it("a reset by force uses the player's own defaults for all values, then they are gone", () => {
    // The color is declared after them, settPerTab before them.
    playerDefaults.write({ [COLOR]: "green", [PER_TAB]: "true" });
    setDefaults(true);
    expect(localStorage.getItem(PER_TAB)).toBe("true");
    expect(sessionStorage.getItem(COLOR)).toBe("green");
    expect(playerDefaults.read()).toBeUndefined();
});
