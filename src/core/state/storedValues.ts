// storedValues.ts -- what the script does with all of its stored values at once:
// hand them out for a file, save them as the player's own defaults, delete them.
//
// Everything here walks the registry, so a value counts as soon as it is
// declared, and keys of the game are never touched. One value alone is read
// and written through its handle (defineState.ts).
import { logHHAuto } from "../log/log";
import { readLogAsObject } from "../log/logStore";
import { deleteStoredValue, getStoredValue, setStoredValue } from "../storage/storage";
import { setDefaults } from "./defaults";
import { playerDefaults } from "./playerDefaults";
import { SETT_PER_TAB_KEY, STATE_KEY_PREFIX, stateRegistry } from "./stateRegistry";

// The log is in the ring of logStore.ts, whose keys are not in the registry.
// Under this key is only the log of an older version, and in an exported file
// the log as an object.
const LOG_KEY = STATE_KEY_PREFIX + "Temp_Logging";

interface StoredText {
    /** The full key, prefix included. */
    key: string;
    /** The name in an exported file: "<storage>.<key>". */
    exportName: string;
    /** Null when the value was never written. */
    text: string | null;
}

/**
 * In the order of the registry, so settPerTab comes first: whoever writes the
 * list back needs it there, because it decides where the others go.
 */
function readStoredTexts(which: "settings" | "all"): StoredText[] {
    const switchedStorage = getStoredValue(SETT_PER_TAB_KEY) === "true" ? "sessionStorage" : "localStorage";
    return Object.entries(stateRegistry)
        .filter(([key, entry]) => key !== LOG_KEY && (which === "all" || entry.HHType === "Setting"))
        .map(([key, entry]) => ({
            key,
            exportName: `${entry.storage === "Storage()" ? switchedStorage : entry.storage}.${key}`,
            // JSON.stringify drops undefined, and the key with it. Null keeps
            // "this never happened" apart from "this is not exported".
            text: getStoredValue(key) ?? null,
        }));
}

const toExport = (texts: StoredText[]): Record<string, string | null> =>
    Object.fromEntries(texts.map(({ exportName, text }) => [exportName, text]));

/** The settings, as the settings file holds them. */
export function exportSettings(): Record<string, string | null> {
    return toExport(readStoredTexts("settings"));
}

/** Every value and the log, in the shape the readers of a debug log expect. */
export function exportAllValues(): Record<string, unknown> {
    return { ...toExport(readStoredTexts("all")), [LOG_KEY]: readLogAsObject() };
}

/** Saves every setting that differs from its declared default as the player's own default. */
export function savePlayerDefaults(): void {
    const changed = readStoredTexts("settings")
        .filter(({ key, text }) => key !== playerDefaults.key && stateRegistry[key].default !== text);
    playerDefaults.write(Object.fromEntries(changed.map(({ key, text }) => [key, text])));
    logHHAuto("HHStoredVar defaults saved !");
}

/** Deletes every value, the settings too. The log stays, to show what led here. */
export function deleteAllValues(): void {
    Object.keys(stateRegistry).filter(key => key !== LOG_KEY).forEach(deleteStoredValue);
    logHHAuto("Deleted all script vars.");
}

/** Deletes the temporary values and puts the defaults in their place. The settings stay. */
export function deleteTempValues(): void {
    const settings = readStoredTexts("settings");
    deleteAllValues();
    setDefaults(true);
    for (const { key, exportName, text } of settings) {
        // Web storage would turn null into the text "null" (#1846). The value
        // keeps the default it has just been given.
        if (text === null) continue;
        logHHAuto(`${exportName}:${text}`);
        // By key and not into the storage it came from: settPerTab was reset too.
        setStoredValue(key, text);
    }
}
