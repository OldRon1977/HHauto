// keyPrefix.ts -- takes the player's values along to another key prefix.
//
// Dormant while STATE_KEY_PREFIX is "HHAuto_". It is kept because changing the
// prefix is the way to keep several accounts apart, the cost is one comparison
// per script start, and a custom prefix without it would cost every player the
// settings on the next page load. Remove it together with that plan, not before.
import { STATE_KEY_PREFIX, stateRegistry } from "../state/stateRegistry";
import { getStorageItem, setStoredValue } from "./storage";

const ORIGINAL_PREFIX = "HHAuto_";

const hasOriginalKeys = (storage: Storage) => Object.keys(storage).some((key) => key.startsWith(ORIGINAL_PREFIX));

export function migrateKeyPrefix(): void {
    if (STATE_KEY_PREFIX === ORIGINAL_PREFIX) return;
    if (!hasOriginalKeys(localStorage) && !hasOriginalKeys(sessionStorage)) return;
    for (const [newKey, entry] of Object.entries(stateRegistry)) {
        const oldKey = newKey.replace(STATE_KEY_PREFIX, ORIGINAL_PREFIX);
        const storage = getStorageItem(entry.storage);
        const value = storage.getItem(oldKey);
        storage.removeItem(oldKey);
        // "" and "0" are stored values too; only a missing one is skipped.
        if (value !== null) setStoredValue(newKey, value);
    }
}
