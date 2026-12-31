// settingTexts.ts -- every setting of the script as the text it is stored as,
// for those who list all settings without knowing any of them.
import { getStoredValue } from "../storage/storage";
import { stateRegistry } from "./stateRegistry";

export interface SettingText {
    /** The full key, prefix included. */
    key: string;
    /** Undefined when nothing is stored. */
    text: string | undefined;
    defaultText: string | undefined;
    isSwitch: boolean;
}

/** Sorted by key: the order of the registry follows the imports. */
export function readSettingTexts(): SettingText[] {
    return Object.entries(stateRegistry)
        .filter(([, entry]) => entry.HHType === "Setting")
        .map(([key, entry]) => ({
            key,
            text: getStoredValue(key),
            defaultText: entry.default,
            isSwitch: entry.valueType === "Boolean",
        }))
        .sort((a, b) => a.key < b.key ? -1 : 1);
}
