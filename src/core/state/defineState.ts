// defineState.ts
//
// Declares one stored value and returns the typed handle to it:
//
//   export const contestEnabled = defineState({
//       key: SK.autoContest, kind: "setting", type: booleanType, default: false,
//       menu: { onNewValue: () => clearTimer("nextContestCollectTime") },
//   });
//   if (contestEnabled.read()) ...
//
// The declaration registers the value (stateRegistry.ts), so it cannot be
// forgotten the way a bare key can. The key is the text in the player's
// storage: renaming it loses the setting, whatever the constant is called.
//
// Reading and writing go through a store that StorageHelper hands in. This
// file imports nothing above core/, and the storage rules (settPerTab, the
// spending switch, the retry on a full storage) stay in one place.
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
    /** Runs when the menu holds another value than the storage did. */
    onNewValue?: () => void;
    /** Runs when the player switches a checkbox on. */
    onSwitchedOn?: () => void;
}

export interface StateDeclaration<T> {
    /** Without the prefix, as in config/StorageKeys.ts. */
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
    /** Only for values that have an input in the settings menu. */
    menu?: StateMenu;
}

export interface State<T> {
    /** The full key, prefix included. */
    readonly key: string;
    read(): T;
    write(value: T): void;
    clear(): void;
}

export interface StateStore {
    read(key: string): string | undefined;
    write(key: string, text: string): void;
    remove(key: string): void;
}

let store: StateStore | null = null;

export function setStateStore(newStore: StateStore): void {
    store = newStore;
}

function getStore(): StateStore {
    if (!store) throw new Error("A state was used before setStateStore() was called");
    return store;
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
        ...(menu && {
            getMenu: true,
            setMenu: true,
            menuType: menu.control ?? (type.valueType === "Boolean" ? "checked" : "value"),
        }),
        ...(menu?.elementId && { customMenuID: menu.elementId }),
        ...(menu?.onNewValue && { newValueFunction: menu.onNewValue }),
        ...(onSwitchedOn && {
            events: { change(this: HTMLInputElement) { if (this.checked) onSwitchedOn(); } },
        }),
    };

    const parse = (text: string | undefined) => text === undefined ? undefined : type.parse(text);
    return {
        key,
        // The default is parsed anew each time, so a caller that changes the
        // list it got does not change the default.
        // Not "??": null is a value of its own (nullableType).
        read: () => {
            const value = parse(getStore().read(key));
            return value === undefined ? parse(defaultText) : value;
        },
        write: (value) => {
            if (value === undefined) getStore().remove(key);
            else getStore().write(key, type.format(value));
        },
        clear: () => getStore().remove(key),
    };
}
