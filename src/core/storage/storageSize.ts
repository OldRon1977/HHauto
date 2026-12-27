// storageSize.ts
//
// How full the two web storages are, for the debug log and the console line
// of the quota recovery (storage.ts). Reads only.
import { STATE_KEY_PREFIX } from "../state/stateRegistry";

/**
 * What the two web storages hold, and how much of it is this script's.
 *
 * getLocalStorageSize() sums localStorage AND sessionStorage over every key,
 * the game's included, and reports one number under a name that reads like
 * HHAuto's own footprint. Beside a quota error that number points at the wrong
 * culprit: measured on a real debug log, 9,867 KB were reported while the
 * registered HHAuto keys came to 50 KB and the log ring to ~5.3 MB -- the
 * remaining ~4.5 MB belonged to the game and appears nowhere in the export,
 * because exportAllValues only walks registered keys.
 *
 * Sizes are approximate: two bytes per UTF-16 code unit, keys counted with
 * their values (getLocalStorageSize counts the values only).
 */
export function getStorageBreakdown(): Record<string, string> {
    const kb = (chars: number) => (chars * 2 / 1024).toFixed(1) + ' KB';
    let local = 0, session = 0, mine = 0;
    const walk = (store: Storage, add: (n: number) => void) => {
        for (const key in store) {
            if (!Object.prototype.hasOwnProperty.call(store, key)) continue;
            const n = key.length + String(store[key] ?? '').length;
            add(n);
            if (key.startsWith(STATE_KEY_PREFIX)) mine += n;
        }
    };
    walk(localStorage, (n) => { local += n; });
    walk(sessionStorage, (n) => { session += n; });
    return {
        localStorage: kb(local),
        sessionStorage: kb(session),
        HHAuto: kb(mine),
        other: kb(local + session - mine),
    };
}

export function getLocalStorageSize() {
    // Approximate size in KB. The factor (16 / 8) converts JavaScript
    // string length (UTF-16 code units) to bytes (16 bits per code
    // unit / 8 bits per byte = 2 bytes). The "+3" is a small constant
    // header allowance carried over from the original implementation;
    // kept as-is because the value is informational only.
    let allStrings = '';
    for (const key in localStorage) {
        if (Object.prototype.hasOwnProperty.call(localStorage, key)) {
            allStrings += localStorage[key];
        }
    }
    for (const key in sessionStorage) {
        if (Object.prototype.hasOwnProperty.call(sessionStorage, key)) {
            allStrings += sessionStorage[key];
        }
    }
    return allStrings ? 3 + ((allStrings.length * 16) / (8 * 1024)) + ' KB' : 'Empty (0 KB)';
}
