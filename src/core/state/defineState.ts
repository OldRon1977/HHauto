// defineState.ts
//
// Declares one stored value and returns the typed handle to it:
//
//   export const contestCollectEnabled = defineState({
//       key: "Setting_autoContest", kind: "setting", type: booleanType, default: false,
//       menu: { onNewValue: () => clearTimer("nextContestCollectTime") },
//   });
//   if (contestCollectEnabled.read()) ...
//
// The declaration registers the value (stateRegistry.ts), so it cannot be
// forgotten the way a bare key can. The key is the text in the player's
// storage: renaming it loses the setting, whatever the constant is called.
//
// Reading and writing go through core/storage, where the storage rules are
// (settPerTab, the spending switch, the retry on a full storage).
//
// A value that carries work across a reload -- the page is gone, the next one
// has to go on -- follows one rule: write it before the action that leaves the
// page, and clear it on the new page once that page shows the work done, not
// when the action is sent. A flag cleared on the old page is gone before the
// new page can read it. Examples: Temp_poaManualCollectAll,
// Temp_lseManualCollectAll, Temp_gearReopenArmorTab, Temp_questNextWorld. Such
// a value is a "session" one unless it has to outlive the tab.
import { deleteStoredValue, getStoredValue, setStoredValue } from "../storage/storage";
import { STATE_KEY_PREFIX, stateRegistry } from "./stateRegistry";
import type { StateStorage } from "./stateRegistry";
import type { StateType } from "./stateTypes";

/**
 * setting:    the player's choice. Exported, survives "delete temp vars".
 * persistent: the script's own memory across tabs and browser restarts.
 * session:    the script's memory for this tab.
 * cache:      a copy of game data that can be fetched again at any time.
 */
export type StateKind = "setting" | "persistent" | "session" | "cache";

const DEFAULT_STORAGE: Record<StateKind, StateStorage> = {
    setting: "Storage()",
    persistent: "localStorage",
    session: "sessionStorage",
    cache: "sessionStorage",
};

export interface StateMenu {
    /** The property of the input that carries the value. */
    control?: "checked" | "value" | "selectedIndex";
    /** Id of the input, when it is not the key without "Setting_". */
    elementId?: string;
    hasThousandsSeparators?: boolean;
    /**
     * What the text field accepts, as the HTML attribute: without anchors. Any
     * other text turns the field red but is stored all the same. A field with
     * thousands separators has its pattern from the menu.
     */
    pattern?: string;
    /** For what a pattern cannot say: the message that turns the field red, "" means fine. */
    findMistake?: (text: string) => string;
    /** Runs when the menu holds another value than the storage did. */
    onNewValue?: () => void;
    /** Runs when the player switches a checkbox on. */
    onSwitchedOn?: () => void;
}

export interface StateDeclaration<T> {
    /** Without the prefix (STATE_KEY_PREFIX): "Setting_..." or "Temp_...". */
    key: string;
    kind: StateKind;
    type: StateType<T>;
    /** Without one, nothing is written until the script does, and read() may return undefined. */
    default?: T;
    /** Only when the storage differs from what the kind implies. */
    storage?: StateStorage;
    /** A stored text that fails this is reset to the default at page load. */
    isValid?: RegExp;
    /** Reads as "false" while the player has not allowed spending. */
    isSpending?: boolean;
    /** Kept when the temporary values are deleted, as after every update: for what cannot be found again. */
    survivesReset?: boolean;
    /** Only for values that have an input in the settings menu. */
    menu?: StateMenu;
}

export interface State<T> {
    /** The full key, prefix included. */
    readonly key: string;
    read(): T;
    /**
     * The stored text as it is, undefined when nothing is stored. For what read()
     * hides behind the default: a missing value, a text of an older version, a
     * text that cannot be read.
     */
    readText(): string | undefined;
    write(value: T): void;
    clear(): void;
}

export function defineState<T>(declaration: StateDeclaration<T> & { default: T }): State<T>;
export function defineState<T>(declaration: StateDeclaration<T>): State<T | undefined>;
export function defineState<T>(declaration: StateDeclaration<T>): State<T | undefined> {
    const { kind, type, menu } = declaration;
    const key = STATE_KEY_PREFIX + declaration.key;
    // Two declarations of one key would silently share a value, and the later
    // one would win depending on the import order.
    if (Object.prototype.hasOwnProperty.call(stateRegistry, key)) {
        throw new Error(`${key} is declared twice`);
    }
    const defaultText = declaration.default === undefined ? undefined : type.format(declaration.default);
    const isValid = declaration.isValid ?? type.isValid;
    const onSwitchedOn = menu?.onSwitchedOn;

    // Optional fields are left out rather than set to undefined.
    stateRegistry[key] = {
        storage: declaration.storage ?? DEFAULT_STORAGE[kind],
        HHType: kind === "setting" ? "Setting" : "Temp",
        valueType: menu?.hasThousandsSeparators ? "Long Integer" : type.valueType,
        kobanUsing: declaration.isSpending ?? false,
        ...(defaultText !== undefined && { default: defaultText }),
        ...(isValid && { isValid }),
        ...(declaration.survivesReset && { survivesReset: true }),
        ...(menu && {
            getMenu: true,
            setMenu: true,
            menuType: menu.control ?? (type.valueType === "Boolean" ? "checked" : "value"),
        }),
        ...(menu?.elementId && { customMenuID: menu.elementId }),
        ...(menu?.pattern !== undefined && { menuPattern: menu.pattern }),
        ...(menu?.findMistake && { findMistake: menu.findMistake }),
        ...(menu?.onNewValue && { newValueFunction: menu.onNewValue }),
        ...(onSwitchedOn && {
            events: { change(this: HTMLInputElement) { if (this.checked) onSwitchedOn(); } },
        }),
    };

    const parse = (text: string | undefined) => text === undefined ? undefined : type.parse(text);
    const readText = (): string | undefined => getStoredValue(key);
    return {
        key,
        // The default is parsed anew each time, so a caller that changes the
        // list it got does not change the default.
        // Not "??": null is a value of its own (nullableType).
        read: () => {
            const value = parse(readText());
            return value === undefined ? parse(defaultText) : value;
        },
        readText,
        write: (value) => {
            if (value === undefined) deleteStoredValue(key);
            else setStoredValue(key, type.format(value));
        },
        clear: () => deleteStoredValue(key),
    };
}
