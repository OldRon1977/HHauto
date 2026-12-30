// unregisteredKeys.ts
//
// Access to localStorage keys that are not in the registry, for which
// storage.ts therefore does nothing.
//
// Used by: game/girlLists.ts (another script's key) and app/pageStart.ts
//          (a retired key).
import { STATE_KEY_PREFIX } from "../state/stateRegistry";

/** The text another script stores under its own key; null without it. */
export function readForeignText(key: string): string | null {
    return localStorage.getItem(key);
}

/** Deletes a value of this script that no file declares any more. */
export function deleteRetiredValue(name: string): void {
    localStorage.removeItem(STATE_KEY_PREFIX + name);
}
