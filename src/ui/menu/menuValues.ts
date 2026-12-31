// menuValues.ts -- what the declaration of a setting (defineState) says about
// its input in the menu.
//
// Where a row stands is in menuAreas.ts. What its input accepts and whether it
// spends kobans comes from the declaration: written down twice, the field and
// the feature that reads the value drift apart (#1844, #1865).

import { STATE_KEY_PREFIX, stateRegistry } from "../../core/state/stateRegistry";
import type { StateEntry } from "../../core/state/stateRegistry";

const thousandsSeparator = (11111).toLocaleString().replace(/1+/g, '');
const THOUSANDS_PATTERN = "[0-9" + thousandsSeparator + "]+";

/** The security switch itself: no "spending" value, because then it would switch itself off. */
const SPENDING_SWITCH_ID = "spendKobans0";

/** The id of the menu element of a value. */
export function menuIdOf(key: string, entry: StateEntry): string {
    return entry.customMenuID ?? key.replace(STATE_KEY_PREFIX + entry.HHType + "_", "");
}

function findEntry(menuId: string): StateEntry | undefined {
    return Object.entries(stateRegistry)
        .find(([key, entry]) => entry.menuType !== undefined && menuIdOf(key, entry) === menuId)?.[1];
}

/** The regex a text field is checked against; undefined when it accepts anything. */
export function findFieldPattern(menuId: string): string | undefined {
    const entry = findEntry(menuId);
    return entry?.valueType === "Long Integer" ? THOUSANDS_PATTERN : entry?.menuPattern;
}

/** The message that turns the field red although it fits its pattern, "" when it is fine. */
export function findFieldMistake(menuId: string, text: string): string {
    return findEntry(menuId)?.findMistake?.(text) ?? "";
}

export function isKobanSwitch(menuId: string): boolean {
    return menuId === SPENDING_SWITCH_ID || findEntry(menuId)?.kobanUsing === true;
}
