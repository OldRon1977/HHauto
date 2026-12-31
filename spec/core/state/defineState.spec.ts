// defineState against the real storage layer: what a declaration registers, and
// what its handle reads and writes. Expected texts are the ones players already
// have in their storage.
import { defineState } from "../../../src/core/state/defineState";
import { STATE_KEY_PREFIX, stateRegistry } from "../../../src/core/state/stateRegistry";
import { booleanType, jsonType, listType, nullableType, numberType, oneOfType, textType } from "../../../src/core/state/stateTypes";
import { setStoredValue } from "../../../src/core/storage/storage";
// Declares the spending switch and calls configureStorage.
import "../../../src/app/stateSetup";

const isStringList = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((item) => typeof item === "string");

let counter = 0;
const uniqueKey = () => `Setting_defineStateSpec${++counter}`;

describe("defineState", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    afterAll(() => {
        for (const key of Object.keys(stateRegistry)) {
            if (key.includes("defineStateSpec")) delete stateRegistry[key];
        }
    });

    describe("registers", () => {
        it("a switch with its menu binding", () => {
            const state = defineState({ key: uniqueKey(), kind: "setting", type: booleanType, default: false, menu: {} });
            expect(stateRegistry[state.key]).toEqual({
                storage: "Storage()", HHType: "Setting", default: "false", valueType: "Boolean",
                getMenu: true, setMenu: true, menuType: "checked", kobanUsing: false,
            });
        });

        it("a large number the menu shows with separators", () => {
            const state = defineState({
                key: uniqueKey(), kind: "setting", type: numberType, default: 20000,
                menu: { hasThousandsSeparators: true, elementId: "other" },
            });
            expect(stateRegistry[state.key]).toMatchObject({
                default: "20000", valueType: "Long Integer", menuType: "value", customMenuID: "other",
            });
        });

        it.each([
            ["persistent", "localStorage", "Temp"],
            ["session", "sessionStorage", "Temp"],
            ["cache", "sessionStorage", "Temp"],
            ["setting", "Storage()", "Setting"],
        ] as const)("%s in %s as %s", (kind, storage, HHType) => {
            const state = defineState({ key: uniqueKey(), kind, type: textType });
            expect(stateRegistry[state.key]).toMatchObject({ storage, HHType });
        });

        it("no default and no menu field when none is declared", () => {
            // setDefaults and the menu ask for the presence of these fields.
            const state = defineState({ key: uniqueKey(), kind: "session", type: textType });
            expect(stateRegistry[state.key]).not.toHaveProperty("default");
            expect(stateRegistry[state.key]).not.toHaveProperty("getMenu");
            expect(stateRegistry[state.key]).not.toHaveProperty("menuType");
        });

        it("the words of oneOfType as the validation", () => {
            const state = defineState({ key: uniqueKey(), kind: "setting", type: oneOfType("off", "girl"), default: "off" });
            const { isValid } = stateRegistry[state.key];
            expect(["off", "girl", "offgirl", "of", ""].map((text) => isValid!.test(text)))
                .toEqual([true, true, false, false, false]);
        });

        it("onSwitchedOn for switching on only", () => {
            const calls: string[] = [];
            const state = defineState({
                key: uniqueKey(), kind: "setting", type: booleanType, default: false,
                menu: { onSwitchedOn: () => calls.push("on") },
            });
            const input = document.createElement("input");
            input.type = "checkbox";
            input.addEventListener("change", stateRegistry[state.key].events!.change);
            input.checked = false;
            input.dispatchEvent(new Event("change"));
            expect(calls).toEqual([]);
            input.checked = true;
            input.dispatchEvent(new Event("change"));
            expect(calls).toEqual(["on"]);
        });

        it("a key only once", () => {
            const key = uniqueKey();
            defineState({ key, kind: "session", type: textType });
            expect(() => defineState({ key, kind: "session", type: textType })).toThrow("declared twice");
        });
    });

    describe("the handle", () => {
        it("reads what older versions stored, and stores the same text", () => {
            const isEnabled = defineState({ key: uniqueKey(), kind: "setting", type: booleanType, default: false });
            localStorage.setItem(isEnabled.key, "true");
            expect(isEnabled.read()).toBe(true);
            isEnabled.write(false);
            expect(localStorage.getItem(isEnabled.key)).toBe("false");

            const filter = defineState({ key: uniqueKey(), kind: "setting", type: listType, default: ["1"] });
            localStorage.setItem(filter.key, "B1:10; B2:5;");
            expect(filter.read()).toEqual(["B1:10", "B2:5"]);
            filter.write(["1", "2"]);
            expect(localStorage.getItem(filter.key)).toBe("1;2");
        });

        it.each(["", "  ", "abc", "NaN"])("reads the default for a number stored as %j", (text) => {
            const limit = defineState({ key: uniqueKey(), kind: "setting", type: numberType, default: 7 });
            localStorage.setItem(limit.key, text);
            expect(limit.read()).toBe(7);
        });

        it("keeps a stored 0", () => {
            const limit = defineState({ key: uniqueKey(), kind: "setting", type: numberType, default: 7 });
            localStorage.setItem(limit.key, "0");
            expect(limit.read()).toBe(0);
        });

        it.each(["null", "5", "{}", "[1]", "[broken"])("reads the default for a list stored as %s", (text) => {
            const rewards = defineState({ key: uniqueKey(), kind: "setting", type: jsonType(isStringList), default: [] });
            localStorage.setItem(rewards.key, text);
            expect(rewards.read()).toEqual([]);
        });

        it("reads and stores \"\" as null through nullableType", () => {
            const list = defineState({
                key: uniqueKey(), kind: "persistent", type: nullableType(jsonType(isStringList)), default: null,
            });
            expect(stateRegistry[list.key].default).toBe("");
            localStorage.setItem(list.key, "");
            expect(list.read()).toBeNull();
            localStorage.setItem(list.key, '["xp"]');
            expect(list.read()).toEqual(["xp"]);
            localStorage.setItem(list.key, "[broken");
            expect(list.read()).toBeNull();
            list.write(null);
            expect(localStorage.getItem(list.key)).toBe("");
        });

        it("tells a stored null from a missing value when there is no default", () => {
            const focus = defineState({ key: uniqueKey(), kind: "session", type: nullableType(textType) });
            expect(focus.read()).toBeUndefined();
            focus.write(null);
            expect(focus.read()).toBeNull();
        });

        it("does not hand out the default itself", () => {
            const rewards = defineState({ key: uniqueKey(), kind: "setting", type: jsonType(isStringList), default: [] });
            rewards.read().push("xp");
            expect(rewards.read()).toEqual([]);
        });

        it("reads undefined without a value and a default, and again after clear", () => {
            const seen = defineState({ key: uniqueKey(), kind: "session", type: textType });
            expect(seen.read()).toBeUndefined();
            seen.write("x");
            expect(sessionStorage.getItem(seen.key)).toBe("x");
            seen.clear();
            expect(sessionStorage.getItem(seen.key)).toBeNull();
            expect(seen.read()).toBeUndefined();
        });

        it("readText tells apart what read answers with the default", () => {
            const focus = defineState({ key: uniqueKey(), kind: "setting", type: oneOfType("off", "girl"), default: "off" });
            expect(focus.readText()).toBeUndefined();
            localStorage.setItem(focus.key, "true");
            expect(focus.readText()).toBe("true");
            expect(focus.read()).toBe("off");
        });

        it("follows settPerTab", () => {
            const isEnabled = defineState({ key: uniqueKey(), kind: "setting", type: booleanType, default: false });
            localStorage.setItem(STATE_KEY_PREFIX + "Setting_settPerTab", "true");
            isEnabled.write(true);
            expect(sessionStorage.getItem(isEnabled.key)).toBe("true");
            expect(localStorage.getItem(isEnabled.key)).toBeNull();
        });

        it("reads a spending switch as off until spending is allowed", () => {
            const isBuying = defineState({ key: uniqueKey(), kind: "setting", type: booleanType, default: false, isSpending: true });
            isBuying.write(true);
            expect(isBuying.read()).toBe(false);
            setStoredValue(STATE_KEY_PREFIX + "Setting_spendKobans0", "true");
            expect(isBuying.read()).toBe(true);
        });
    });
});
