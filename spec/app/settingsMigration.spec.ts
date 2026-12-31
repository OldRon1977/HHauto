import { MockHelper } from "../testHelpers/MockHelpers";
import { migrateOldSettings } from "../../src/app/settingsMigration";

const STARS = "HHAuto_Setting_autoLoveRaidMythicOnly";
const FOCUS = "HHAuto_Setting_autoSeasonIgnoreNoGirls";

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

it("writes nothing when nothing is stored", () => {
    migrateOldSettings();
    expect(Object.keys(localStorage).filter((key) => key.includes("_Setting_"))).toEqual([]);
});
