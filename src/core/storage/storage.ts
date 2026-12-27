// storage.ts
//
// The one way to the script's values in localStorage and sessionStorage. The
// handles of defineState (core/state/defineState.ts) go through here, and so
// does every access by key.
//
// IMPORTANT: getStoredValue / setStoredValue / deleteStoredValue ONLY work for
// keys that are registered (core/state/stateRegistry.ts). Unregistered keys
// are silently dropped on write and return undefined on read -- no error, no
// log, just a no-op. A new SK/TK entry in StorageKeys.ts MUST also be declared
// with defineState, otherwise nothing will be persisted.
//
// Key design decisions:
//   - Settings use localStorage (survive tab close); temp vars use
//     sessionStorage (reset per session) unless the user enables
//     per-tab isolation (settPerTab), which puts everything in session.
//   - Write errors (storage full) trigger a log cleanup and one retry.
//   - A value that spends kobans reads "false" while the player has not
//     allowed spending.
//
// Which key allows spending, and which values are given up on a full storage,
// is the script's business and not this file's: config/HHStoredVars.ts hands
// both in with configureStorage, where it declares the values.
//
// Direct access to localStorage or sessionStorage is reserved for this folder,
// the log ring (core/log/logStore.ts, which this file clears when the storage
// is full), the backoff after a "Forbidden" (core/scheduler/forbiddenBackoff.ts
// takes the storage as a parameter; the start reads it on a page without the
// game), and game-side state that the script does not own
// (e.g. localStorage.sort_by, set by the game's harem UI). Anything else is a
// bypass that defeats the registry, the spending switch and the quota retry.
import { safeJsonParse } from "../json";
import { logHHAuto } from "../log/log";
import { clearLog, dropOldestChunks } from "../log/logStore";
import { SETT_PER_TAB_KEY, stateRegistry } from "../state/stateRegistry";
import type { StateEntry } from "../state/stateRegistry";
import { getLocalStorageSize } from "./storageSize";

export interface StorageConfig {
    /** Full key of the switch that allows spending. */
    spendingSwitchKey: string;
    /** Full keys of large values that can be fetched again; deleted when the storage is full. */
    dropWhenFullKeys: readonly string[];
}

// Until configureStorage ran no value is declared that either one concerns.
// Spending counts as not allowed.
let config: StorageConfig = { spendingSwitchKey: "", dropWhenFullKeys: [] };

export function configureStorage(newConfig: StorageConfig): void {
    config = newConfig;
}

function entryOf(key: string): StateEntry | undefined {
    return Object.prototype.hasOwnProperty.call(stateRegistry, key) ? stateRegistry[key] : undefined;
}

/**
 * Returns the active "default" storage based on the settPerTab toggle.
 * When settPerTab is "true", per-tab isolation is on: every Storage()
 * key lives in sessionStorage and is therefore tab-local.
 *
 * IMPORTANT side-effect of toggling settPerTab at runtime: existing
 * Storage()-typed values do NOT migrate between localStorage and
 * sessionStorage. Settings recorded under one mode become invisible
 * (defaults take over) when the user flips to the other mode and
 * reappear when they flip back. This is intentional -- per-tab mode
 * is supposed to start fresh -- but it is not currently surfaced to
 * the user in the menu UI.
 */
function getStorage(): Storage {
    return getStoredValue(SETT_PER_TAB_KEY) === "true" ? sessionStorage : localStorage;
}

/** The storage behind a StateStorage name; localStorage for any other text. */
export function getStorageItem(inStorageType: string): Storage {
    switch (inStorageType) {
        case 'sessionStorage':
            return sessionStorage;
        case 'Storage()':
            return getStorage();
        default:
            return localStorage;
    }
}

export function getStoredValue(inVarName: string): any {
    const entry = entryOf(inVarName);
    if (!entry) return undefined;
    const storedValue = getStorageItem(entry.storage)[inVarName];
    if (!entry.kobanUsing) return storedValue;
    // Check main switch for spending Koban via a direct storage read,
    // NOT recursion via getStoredValue, to avoid an infinite call stack
    // if the switch itself were ever (accidentally) registered
    // with kobanUsing: true. The master switch is itself a Storage()
    // entry so we route through getStorageItem with its registered type.
    const masterEntry = entryOf(config.spendingSwitchKey);
    const masterValue = masterEntry ? getStorageItem(masterEntry.storage)[config.spendingSwitchKey] : undefined;
    return masterValue === "true" ? storedValue : "false";
}

export function setStoredValue(inVarName: string, inValue: any, retry: boolean = false): void {
    const entry = entryOf(inVarName);
    if (!entry) return;
    try {
        getStorageItem(entry.storage)[inVarName] = inValue;
    } catch (e) {
        // Robust catch: destructuring `{ errName, message }` from a
        // non-Error throw (primitive, plain object missing those keys)
        // would throw a TypeError out of setStoredValue itself --
        // catastrophic in the AutoLoop hot-loop where this runs >100x
        // per tick. Coerce to a string message instead.
        const message = (e instanceof Error) ? e.message : String(e);
        // First attempt: give up the oldest log chunks only. The retry (retry
        // === true) is the one that clears the ring, so a single quota error
        // no longer costs the whole log.
        cleanLogsInStorage(retry);
        logHHAuto(`ERROR: Can't save value in storage for ${inVarName} (${message}), ${retry?'user storage need to be cleaned':'retry...'}`);
        if (!retry) setStoredValue(inVarName, inValue, true);
    }
}

export function deleteStoredValue(inVarName: string): void {
    const entry = entryOf(inVarName);
    if (entry) getStorageItem(entry.storage).removeItem(inVarName);
}

/**
 * Parse a stored JSON value, falling back to defaultValue.
 *
 * The fallback covers a MISSING key and BROKEN JSON -- nothing else. T is
 * erased at runtime, so a stored "null", "5" or "{}" parses successfully and
 * is handed back as-is, whatever the annotation claims. For array-typed
 * settings use getStoredArray, which checks; #1846 was a <string[]> read that
 * returned null and threw on the next .includes().
 */
export function getStoredJSON<T>(key: string, defaultValue: T, reviver?: (key: string, value: any) => any): T {
    return safeJsonParse(getStoredValue(key), defaultValue, reviver);
}

/**
 * Array-typed settings read back through a runtime check.
 *
 * getStoredJSON hands back whatever JSON.parse produced -- the type
 * parameter is erased at runtime. The stored text "null" parses fine, so a
 * <string[]> annotation can still yield null, and the next .includes() throws
 * (#1846). That "null" is not only a hand-edited config: exportSettings
 * (core/state/storedValues.ts) hands out never-written keys as null on purpose,
 * and older versions wrote it back. The current writers skip null, but profiles carrying
 * it are still out there, so the read stays guarded.
 */
export function getStoredArray<T>(key: string): T[] {
    const parsed = getStoredJSON<unknown>(key, []);
    return Array.isArray(parsed) ? parsed as T[] : [];
}

/**
 * Make room after a storage write was refused.
 *
 * `full` is the caller's second attempt. The first one only sacrifices the
 * oldest chunks of the log ring: the failing write is a few hundred bytes,
 * two chunks are 256 KB, and the log is what a bug report is written from.
 * Measured on a real session -- one quota error on an unrelated key at 09:34
 * left a log that began at 09:34, five hours short of the run it documented.
 * Only when that frees nothing, or when the retry fails as well, does the
 * whole ring go. The values of dropWhenFullKeys go every time.
 *
 * Called from setStoredValue's quota-error path, so this function MUST NOT
 * write to storage itself -- only delete. A write here would hit the same
 * full storage, throw again and recurse through setStoredValue's catch. The
 * console gets a one-line breadcrumb instead.
 */
export function cleanLogsInStorage(full = false): void {
    const sizeBefore = getLocalStorageSize();
    let what: string;
    if (full) {
        clearLog();
        what = 'the whole log ring';
    } else {
        const dropped = dropOldestChunks();
        if (dropped > 0) {
            what = `the ${dropped} oldest log chunk(s)`;
        } else {
            // Only the chunk being written to is left, so there is nothing
            // older to give: the partial path would free nothing and the
            // caller's retry would fail for the same reason.
            clearLog();
            what = 'the whole log ring (nothing older to drop)';
        }
    }
    config.dropWhenFullKeys.forEach(deleteStoredValue);
    console.log(`HHAuto: cleanLogsInStorage cleared ${[what, ...config.dropWhenFullKeys].join(' and ')}; storage size before clean ${sizeBefore}`);
}
