import { MockHelper } from "../testHelpers/MockHelpers";
import { resetAfterUpdate } from "../../src/app/scriptUpdate";
import { debugDeleteTempVars, setSetDefaultsRef } from "../../src/Helper/StorageHelper";
import { setDefaults } from "../../src/Service/StartService";

const VERSION = "HHAuto_Temp_scriptversion";
const MASTER = "HHAuto_Setting_master";
const TEMP = "HHAuto_Temp_autoLoopTimeMili";

const gm = GM as unknown as { info?: { script: { version: string } } };

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    MockHelper.mockDomain("www.hentaiheroes.com", "/home.html");
    setSetDefaultsRef(setDefaults);
    gm.info = { script: { version: "2.0.0" } };
    localStorage.setItem(MASTER, "true");
    localStorage.setItem(TEMP, "5000");
});

afterEach(() => { delete gm.info; });

it.each([["another version", "1.0.0"], ["no version", null]])(
    "after %s the temporary values go back to their defaults and the settings stay", (_name, previous) => {
        if (previous !== null) localStorage.setItem(VERSION, previous);
        resetAfterUpdate(debugDeleteTempVars);
        expect(localStorage.getItem(TEMP)).toBe("1000");
        expect(localStorage.getItem(MASTER)).toBe("true");
        expect(localStorage.getItem(VERSION)).toBe("2.0.0");
    });

it("the next page load with the same version deletes nothing", () => {
    resetAfterUpdate(debugDeleteTempVars);
    localStorage.setItem(TEMP, "5000");
    resetAfterUpdate(debugDeleteTempVars);
    expect(localStorage.getItem(TEMP)).toBe("5000");
});

it("does not try again when the deletion fails", () => {
    expect(() => resetAfterUpdate(() => { throw new Error("no access"); })).toThrow("no access");
    expect(localStorage.getItem(VERSION)).toBe("2.0.0");
});
