// Declares the season collect list; a key that is not declared is not written.
import '../../../src/features/season/state';
import '../../../src/features/boosters/state';
import { looksLikeJson, safeJsonParse } from '../../../src/core/json';
import { getStoredJSON, getStoredValue, setStoredValue } from "../../../src/core/storage/storage";
import "../../../src/app/stateSetup";
import { STATE_KEY_PREFIX } from "../../../src/core/state/stateRegistry";

/**
 * Storage migration spec.
 *
 * When an HHAuto release reads a storage value
 * that was written by an older release (different format, different
 * type, missing key, broken JSON), the reader must not throw. The
 * default value falls in if the input cannot be parsed.
 *
 * The spec exercises three layers:
 *   1. `safeJsonParse` -- the central try/catch + default-value helper
 *   2. `looksLikeJson` -- the regex-based pre-check used as a guard before
 *      direct `JSON.parse` calls in modules
 *   3. `getStoredJSON` -- the public reader that delegates to
 *      `safeJsonParse`
 *
 * Plus one constructed entry per stored value shape, written straight into
 * web storage, to check what the readers hand back for it.
 */

describe("storage migration -- safeJsonParse", () => {
    it("returns the default for undefined input", () => {
        expect(safeJsonParse(undefined, "fallback")).toBe("fallback");
    });

    it("returns the default for null input", () => {
        expect(safeJsonParse(null, "fallback")).toBe("fallback");
    });

    it("returns the default for an empty string", () => {
        expect(safeJsonParse("", { ok: false })).toEqual({ ok: false });
    });

    it("returns the default for malformed JSON", () => {
        expect(safeJsonParse("{not: json}", [])).toEqual([]);
        expect(safeJsonParse("[1,2,", [])).toEqual([]);
        expect(safeJsonParse("undefined", null)).toBeNull();
    });

    it("parses well-formed JSON arrays", () => {
        expect(safeJsonParse("[]", null)).toEqual([]);
        expect(safeJsonParse("[1,2,3]", null)).toEqual([1, 2, 3]);
    });

    it("parses well-formed JSON objects", () => {
        expect(safeJsonParse('{"a":1,"b":"x"}', null)).toEqual({ a: 1, b: "x" });
    });

    it("parses JSON primitives", () => {
        expect(safeJsonParse("true", null)).toBe(true);
        expect(safeJsonParse("false", null)).toBe(false);
        expect(safeJsonParse("42", null)).toBe(42);
        expect(safeJsonParse('"hello"', null)).toBe("hello");
    });

    it("supports a reviver callback", () => {
        const result = safeJsonParse<{ x: number }>(
            '{"x":3}',
            { x: 0 },
            (key, value) => (key === "x" ? (value as number) * 2 : value),
        );
        expect(result.x).toBe(6);
    });

    it("falls back if the reviver throws", () => {
        const result = safeJsonParse(
            '{"x":1}',
            { fallback: true },
            () => { throw new Error("boom"); },
        );
        expect(result).toEqual({ fallback: true });
    });
});

describe("storage migration -- looksLikeJson", () => {
    it.each([
        [undefined, false],
        [null, false],
        ["", false],
        ["   ", false],
    ])("rejects empty/whitespace-ish input %p", (input, expected) => {
        expect(looksLikeJson(input)).toBe(expected);
    });

    it("recognises JSON arrays and objects", () => {
        expect(looksLikeJson("[]")).toBe(true);
        expect(looksLikeJson("[1,2,3]")).toBe(true);
        expect(looksLikeJson('{"a":1}')).toBe(true);
    });

    it("recognises JSON primitives", () => {
        expect(looksLikeJson("true")).toBe(true);
        expect(looksLikeJson("false")).toBe(true);
        expect(looksLikeJson("null")).toBe(true);
        expect(looksLikeJson("42")).toBe(true);
        expect(looksLikeJson('"hello"')).toBe(true);
    });

    it("rejects clearly malformed JSON", () => {
        // looksLikeJson is the pre-check used in front of `JSON.parse` calls
        // in modules. It is intentionally regex-based and not as strict
        // as `JSON.parse` itself -- some malformed payloads slip through
        // (e.g. `"[1,2,"`). The hard guard against malformed input
        // remains `safeJsonParse`, which catches the real `JSON.parse`
        // exception. The cases below are the unambiguous rejects.
        expect(looksLikeJson("{not: json}")).toBe(false);
        expect(looksLikeJson("undefined")).toBe(false);
        expect(looksLikeJson("not-json-at-all")).toBe(false);
    });

    it("documents the known liberal-regex behavior", () => {
        // Trailing-comma input slips through the regex pre-check.
        // Callers must still wrap the parse in safeJsonParse (try/catch).
        expect(looksLikeJson("[1,2,")).toBe(true);
        // The matching safeJsonParse call must not blow up:
        expect(safeJsonParse("[1,2,", null)).toBeNull();
    });
});

describe("storage migration -- getStoredJSON", () => {
    const KEY = STATE_KEY_PREFIX + "Setting_autoSeasonCollectablesList";

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    it("returns the default when the key is missing from storage", () => {
        expect(getStoredJSON(KEY, ["default-marker"])).toEqual(["default-marker"]);
    });

    it("returns the default when the key is the empty string", () => {
        setStoredValue(KEY, "");
        expect(getStoredJSON(KEY, ["default-marker"])).toEqual(["default-marker"]);
    });

    it("returns the default when the stored value is malformed JSON", () => {
        setStoredValue(KEY, "{not: json}");
        expect(getStoredJSON(KEY, ["default-marker"])).toEqual(["default-marker"]);
    });

    it("returns the default for an unregistered key (getStoredValue -> undefined)", () => {
        expect(getStoredJSON("HHAuto_Setting_does_not_exist", { ok: false })).toEqual({ ok: false });
    });

    it("parses a well-formed JSON-array stored value", () => {
        setStoredValue(KEY, "[1,2,3]");
        expect(getStoredJSON<number[]>(KEY, [])).toEqual([1, 2, 3]);
    });

    it("parses a well-formed JSON-object stored value", () => {
        // pick a key that accepts an object payload via the storage round-trip
        const haremSizeKey = "HHAuto_Temp_HaremSize";
        setStoredValue(haremSizeKey, JSON.stringify({ count: 1716, count_date: 1715000000 }));
        const result = getStoredJSON<{ count: number; count_date: number }>(haremSizeKey, { count: 0, count_date: 0 });
        expect(result).toEqual({ count: 1716, count_date: 1715000000 });
    });
});

describe("storage migration -- stored value shapes", () => {
    const PARANOIA = "100-200/Sleep:20000-21000|Active:300-400|Casual:1000-2000"
        + "/4:Sleep|9:Active|13:Casual|19:Active|24:Sleep";

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    // None of these keys spends Koban, so getStoredValue returns the slot as it
    // is; settPerTab is unset, so the settings are read from localStorage.
    it.each<[string, "localStorage" | "sessionStorage", string, string, unknown]>([
        ["boolean", "localStorage", "Setting_master", "true", true],
        ["integer", "localStorage", "Setting_kobanBank", "123000000", 123000000],
        ["semicolon list", "localStorage", "Setting_autoEquipBoostersSlots", "B1;B2;B4", ["fallback"]],
        ["empty JSON array", "localStorage", "Setting_autoSeasonCollectablesList", "[]", []],
        ["paranoia settings", "localStorage", "Setting_paranoiaSettings", PARANOIA, ["fallback"]],
        ["sessionStorage entry", "sessionStorage", "Temp_sandalwoodMaxUsages", "7", 7],
    ])("reads a %s back unchanged", (_shape, bucket, name, stored, json) => {
        const key = STATE_KEY_PREFIX + name;
        window[bucket].setItem(key, stored);

        expect(getStoredValue(key)).toBe(stored);
        // What does not parse as JSON falls back to the default.
        expect(getStoredJSON<unknown>(key, ["fallback"])).toEqual(json);
    });
});
