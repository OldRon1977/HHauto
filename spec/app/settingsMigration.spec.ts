import { MockHelper } from "../testHelpers/MockHelpers";
import { migrateOldSettings } from "../../src/app/settingsMigration";
import { setDefaults } from "../../src/core/state/defaults";

const STARS = "HHAuto_Setting_autoLoveRaidMythicOnly";
const FOCUS = "HHAuto_Setting_autoSeasonIgnoreNoGirls";
const BUY_LIST = "HHAuto_Setting_autoBuyBoostersFilter";
const MAX_BOOSTER = "HHAuto_Setting_maxBooster";
const DEFAULTS = "HHAuto_Setting_saveDefaults";
const HARD_MODE = "HHAuto_Setting_autoLabyHard";
const PATH = "HHAuto_Setting_autoLabyPath";

const readDefaults = () => JSON.parse(localStorage.getItem(DEFAULTS)!) as unknown;

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    MockHelper.mockDomain("www.hentaiheroes.com", "/home.html");
});

describe("Stars of the love raids", () => {
    it.each([
        ["true", "exact5"], ["false", "off"],
        ["1", "exact3"], ["2", "exact5"], ["4", "exact5"],
        ["0", "off"], ["3", "exact3"], ["5", "exact5"], ["6", "exact5"],
        // Today's texts, and one nobody knows: setDefaults resets that one.
        ["off", "off"], ["exact3", "exact3"], ["min3", "min3"], ["exact5", "exact5"], ["7", "7"],
    ])("%s becomes %s", (stored, expected) => {
        localStorage.setItem(STARS, stored);
        migrateOldSettings();
        expect(localStorage.getItem(STARS)).toBe(expected);
    });
});

describe("Focus of the season", () => {
    it.each([
        ["true", "girlAndSkin"], ["false", "off"],
        ["off", "off"], ["girl", "girl"], ["girlAndSkin", "girlAndSkin"],
    ])("%s becomes %s", (stored, expected) => {
        localStorage.setItem(FOCUS, stored);
        migrateOldSettings();
        expect(localStorage.getItem(FOCUS)).toBe(expected);
    });
});

describe("Max Booster", () => {
    it("gives its amount to the entries without one and goes", () => {
        localStorage.setItem(BUY_LIST, "B1:3;MB1");
        localStorage.setItem(MAX_BOOSTER, "20");
        migrateOldSettings();
        expect(localStorage.getItem(BUY_LIST)).toBe("B1:3;MB1:20");
        expect(localStorage.getItem(MAX_BOOSTER)).toBeNull();
    });

    it("goes when it is empty, and the list stays", () => {
        localStorage.setItem(BUY_LIST, "B1;B2");
        localStorage.setItem(MAX_BOOSTER, "");
        migrateOldSettings();
        expect(localStorage.getItem(BUY_LIST)).toBe("B1;B2");
        expect(localStorage.getItem(MAX_BOOSTER)).toBeNull();
    });

    it("is taken from the player's defaults when it is not stored, and goes there too", () => {
        localStorage.setItem(BUY_LIST, "MB1");
        // A setting that was never written is saved as null.
        localStorage.setItem(DEFAULTS, JSON.stringify({ [BUY_LIST]: "B4", [MAX_BOOSTER]: "5", [HARD_MODE]: null }));
        migrateOldSettings();
        expect(localStorage.getItem(BUY_LIST)).toBe("MB1:5");
        expect(readDefaults()).toEqual({ [BUY_LIST]: "B4:5", [HARD_MODE]: null });
    });

    it("the stored amount goes before the one in the player's defaults", () => {
        localStorage.setItem(BUY_LIST, "MB1");
        localStorage.setItem(MAX_BOOSTER, "20");
        localStorage.setItem(DEFAULTS, JSON.stringify({ [BUY_LIST]: "B4", [MAX_BOOSTER]: "5" }));
        migrateOldSettings();
        expect(localStorage.getItem(BUY_LIST)).toBe("MB1:20");
        expect(readDefaults()).toEqual({ [BUY_LIST]: "B4:5" });
    });

    // "Save as default" writes null for a setting that was never stored, and a
    // new tab with settings of its own has no list yet.
    it.each([
        { title: "never stored", savedList: "B4:5", savedMax: null },
        { title: "of an old version", savedList: "B4", savedMax: "5" },
    ])("in the player's defaults, $title, does not empty the list of a new tab", ({ savedList, savedMax }) => {
        localStorage.setItem("HHAuto_Setting_settPerTab", "true");
        localStorage.setItem(DEFAULTS, JSON.stringify({ [BUY_LIST]: savedList, [MAX_BOOSTER]: savedMax }));
        migrateOldSettings();
        setDefaults();
        expect(sessionStorage.getItem(BUY_LIST)).toBe("B4:5");
        expect(sessionStorage.getItem(MAX_BOOSTER)).toBeNull();
    });

    it("leaves a list without amounts and the player's defaults alone when there is none", () => {
        localStorage.setItem(BUY_LIST, "B1");
        localStorage.setItem(DEFAULTS, JSON.stringify({ [BUY_LIST]: "B4" }));
        migrateOldSettings();
        expect(localStorage.getItem(BUY_LIST)).toBe("B1");
        expect(readDefaults()).toEqual({ [BUY_LIST]: "B4" });
    });
});

describe("Hard mode of the labyrinth", () => {
    it.each<[string, string | null, string | null]>([
        ["true", null, "red"],
        ["true", "off", "red"],
        ["true", "treasure", "treasure"],
        ["false", "off", "off"],
        ["false", null, null],
    ])("%s with the path %s leads to the path %s and goes", (hardMode, path, expected) => {
        localStorage.setItem(HARD_MODE, hardMode);
        if (path !== null) localStorage.setItem(PATH, path);
        migrateOldSettings();
        expect(localStorage.getItem(PATH)).toBe(expected);
        expect(localStorage.getItem(HARD_MODE)).toBeNull();
    });
});

it("writes nothing when nothing is stored", () => {
    migrateOldSettings();
    expect(Object.keys(localStorage).filter((key) => key.includes("_Setting_"))).toEqual([]);
});

it("the defaults do not bring the retired settings back", () => {
    localStorage.setItem(MAX_BOOSTER, "20");
    localStorage.setItem(HARD_MODE, "true");
    migrateOldSettings();
    setDefaults();
    // The defaults did run.
    expect(localStorage.getItem(FOCUS)).toBe("off");
    expect(localStorage.getItem(MAX_BOOSTER)).toBeNull();
    expect(localStorage.getItem(HARD_MODE)).toBeNull();
});
