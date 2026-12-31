// stateRegistry.ts
//
// The one list of every value the script stores. Reading, writing, the
// settings menu, the defaults, the export and "delete all" walk this list; a
// key that is not in it is ignored on write and undefined on read.
//
// Values get in through defineState (defineState.ts), once the file that
// declares them is loaded; app/stateSetup.ts loads those no feature brings in.
//
// This file imports nothing. Modules declare their values while they load, so
// the list has to exist before any of them, import cycles included.

/** Every stored key starts with this, to stay apart from the game's own keys. */
export const STATE_KEY_PREFIX: string = "HHAuto_";

/** "Storage()" follows settPerTab: sessionStorage when it is on, else localStorage. */
export type StateStorage = "localStorage" | "sessionStorage" | "Storage()";

/** One stored value, in the form the menu binding and the storage layer read. */
export interface StateEntry {
    storage: StateStorage;
    /** "Setting" is exported and survives "delete temp vars"; "Temp" does only with survivesReset. */
    HHType: "Setting" | "Temp";
    survivesReset?: boolean;
    default?: string;
    isValid?: RegExp;
    valueType?: string;
    getMenu?: boolean;
    setMenu?: boolean;
    menuType?: string;
    customMenuID?: string;
    menuPattern?: string;
    findMistake?: (text: string) => string;
    kobanUsing?: boolean;
    newValueFunction?: () => void;
    events?: Record<string, (this: HTMLInputElement) => void>;
}

export const SETT_PER_TAB_KEY = STATE_KEY_PREFIX + "Setting_settPerTab";

// settPerTab stands here and not beside the other settings because it has to be
// the first entry: it decides which storage every "Storage()" key after it
// uses, and which module declares its values first depends on the import order.
export const stateRegistry: Record<string, StateEntry> = {
    [SETT_PER_TAB_KEY]: {
        default: "false",
        storage: "localStorage",
        HHType: "Setting",
        valueType: "Boolean",
        getMenu: true,
        setMenu: true,
        menuType: "checked",
        kobanUsing: false,
    },
};
