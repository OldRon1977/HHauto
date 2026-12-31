// defaults.ts -- puts the default into every stored value that is missing or
// holds a text its declaration does not allow.
//
// The player's own default (playerDefaults.ts) goes before the declared one. A
// value without a declared default is never created, only removed when its text
// is not allowed.
import { logHHAuto } from "../log/log";
import { getStorageItem } from "../storage/storage";
import { playerDefaults } from "./playerDefaults";
import { stateRegistry } from "./stateRegistry";

/**
 * Checks the given values, every value when none are given; with `force` they
 * are reset, among all of them the settings of the player too.
 */
export function setDefaults(force = false, entries = Object.entries(stateRegistry)): void {
    // Read before the loop: a reset by force deletes them on the way, and which
    // values come after them depends on the import order.
    const ownDefaults = playerDefaults.read() ?? {};
    for (const [key, entry] of entries) {
        // Asked for each value: settPerTab is the first entry, and where the
        // others are stored depends on what it has just been set to.
        const storage = getStorageItem(entry.storage);
        const stored = storage[key] as string | undefined;
        const isInvalid = stored !== undefined && entry.isValid !== undefined && !entry.isValid.test(stored);
        if (isInvalid) {
            logHHAuto(`HHStoredVar ${key} is invalid, reseting.`);
            logHHAuto(`HHStoredVar ${key} current value : ${stored}`);
        }
        if (entry.default === undefined) {
            if (force || isInvalid) storage.removeItem(key);
        } else if (stored === undefined || force || isInvalid) {
            storage[key] = chooseDefault(key, entry.default, ownDefaults[key], entry.isValid);
        }
    }
}

function chooseDefault(key: string, declaredDefault: string, ownDefault: string | null | undefined, isValid: RegExp | undefined): string {
    // null: the player saved the defaults while this value had never been written.
    if (ownDefault !== null && ownDefault !== undefined && (isValid === undefined || isValid.test(ownDefault))) {
        logHHAuto(`HHStoredVar ${key} set to user default value : ${ownDefault}`);
        return ownDefault;
    }
    logHHAuto(`HHStoredVar ${key} set to default value : ${declaredDefault}`);
    return declaredDefault;
}
