// MenuSettings.ts
//
// Settings binding: moves values between the DOM menu inputs and persistent
// storage. `setMenuValues` writes stored settings into the inputs, `getMenuValues`
// reads inputs back into storage, and `addEventsOnMenuItems` wires the change/keyup
// listeners declared on each entry of the state registry.
// `preventKobanUsingSwitchUnauthorized` is the guard used by koban-spending
// toggles.
//
// The storage of an entry is asked for one entry at a time: settPerTab is the
// first of the registry and decides where the "Storage()" values after it are.

import { NumberHelper, add1000sSeparator1 } from "../../core/NumberHelper";
import { setDefaults } from "../../core/state/defaults";
import { STATE_KEY_PREFIX, stateRegistry } from "../../core/state/stateRegistry";
import type { StateEntry } from "../../core/state/stateRegistry";
import { getStorageItem, setStoredValue } from "../../core/storage/storage";
import { isDisplayedHHPopUp } from "../HHPopup";

/** The id of the menu element of a value. */
function menuIdOf(key: string, entry: StateEntry): string {
    return entry.customMenuID ?? key.replace(STATE_KEY_PREFIX + entry.HHType + "_", "");
}

export function setMenuValues()
{
    if (document.getElementById("sMenu") === null)
    {
        return;
    }
    setDefaults();

    for (const [key, entry] of Object.entries(stateRegistry))
    {
        const storageItem = getStorageItem(entry.storage);
        const menuElement = document.getElementById(menuIdOf(key, entry));
        if (
            storageItem[key] !== undefined
            && entry.setMenu
            && entry.valueType !== undefined
            && entry.menuType !== undefined
            && menuElement != null
        )
        {
            let itemValue = storageItem[key];
            switch (entry.valueType)
            {
                case "Long Integer":
                    itemValue = NumberHelper.add1000sSeparator(itemValue);
                    break;
                case "Boolean":
                    itemValue = itemValue === "true";
                    break;
            }
            (menuElement as unknown as Record<string, unknown>)[entry.menuType] = itemValue;
        }
    }
}


export function getMenuValues()
{
    if (document.getElementById("sMenu") === null)
    {
        return;
    }
    if (isDisplayedHHPopUp() === 'loadConfig') {return}

    for (const [key, entry] of Object.entries(stateRegistry))
    {
        const storageItem = getStorageItem(entry.storage);
        const menuElement = document.getElementById(menuIdOf(key, entry));
        if (
            entry.getMenu
            && entry.valueType !== undefined
            && entry.menuType !== undefined
            && menuElement != null
        )
        {
            const currentValue = storageItem[key];
            let menuValue = String((menuElement as unknown as Record<string, unknown>)[entry.menuType]);
            switch (entry.valueType)
            {
                case "Long Integer":
                    menuValue = String(NumberHelper.remove1000sSeparator(menuValue));
                    break;
            }
            storageItem[key] = menuValue;
            if (currentValue !== menuValue && entry.newValueFunction !== undefined)
            {
                entry.newValueFunction.apply(undefined);
            }
        }
    }
    setDefaults();
}


export function preventKobanUsingSwitchUnauthorized(this: any)
{

    if (this.checked && !(<HTMLInputElement>document.getElementById("spendKobans0")).checked)
    {
        const idToDisable = this.id;
        setTimeout(function(){(<HTMLInputElement>document.getElementById(idToDisable)).checked = false;},500);
    }
}

export function addEventsOnMenuItems()
{
    for (const [key, entry] of Object.entries(stateRegistry))
    {
        const menuElement = document.getElementById(menuIdOf(key, entry));
        if(menuElement != null) {
            if (entry.valueType === "Long Integer")
            {
                menuElement.addEventListener("keyup",add1000sSeparator1);
            }
            if (entry.events !== undefined)
            {
                for (const [event, listener] of Object.entries(entry.events))
                {
                    menuElement.addEventListener(event, listener);
                }
            }
            if (entry.kobanUsing)
            {
                menuElement.addEventListener("change", preventKobanUsingSwitchUnauthorized);
            }
            if (entry.menuType === "checked")
            {
                menuElement.addEventListener("change",function (this: HTMLElement)
                                                                {
                    if (entry.newValueFunction !== undefined)
                    {
                        entry.newValueFunction.apply(undefined);
                    }
                    setStoredValue(key,(<HTMLInputElement>this).checked)
                });
            }
        }
    }
}
