// StorageHelper.ts
//
// What the script does with the whole set of its stored values: export them
// (settings file, debug log), reset them to the defaults or to the player's
// own defaults, delete them. Also the popup for selecting which reward types
// to auto-collect.
//
// migrateHHVars copies settings over to a custom key prefix; dormant while the
// prefix is hardcoded, see its comment.
//
// Reading and writing a single value is core/storage/storage.ts.
//
// Used by: StartService (menu buttons, start), DebugLogExport, Shop, HHStoredVars.
import { nowMs } from "../core/clock";
import { fillHHPopUp } from "../Utils/HHPopup";
import { logHHAuto } from "../core/log/log";
import { readLogAsObject } from "../core/log/logStore";
import { deleteStoredValue, getStorageItem, getStoredArray, getStoredJSON, getStoredValue, setStoredValue } from "../core/storage/storage";
import { HHStoredVars } from "../config/HHStoredVars";
// The prefix from the leaf module: GENERIC_COLLECT_LISTS below is built while
// this file loads, which may be in the middle of loading HHStoredVars.
import { HHStoredVarPrefixKey, SK, TK } from "../config/StorageKeys";
import { ConfigHelper } from "../game/ConfigHelper";
// Import from the leaf module directly (not the HHMenuHelper facade) so this
// helper does not join HHMenuHelper's import cycles (ARCH-001).
import { getMenuValues } from "./menu/MenuSettings";
import { getTextForUI } from "./LanguageHelper";

// setDefaults reference, injected from the boot path (src/index.ts) instead
// of a static Helper -> Service/StartService import: that edge sat in 127 of
// the baseline import cycles (ARCH-001; pattern: setPachinkoAutoLoopKick).
// Loud guard instead of a silent noop: a missed wiring must fail visibly, not
// skip the defaults reset.
let setDefaultsRef: ((forceDefault?: boolean) => void) | null = null;
export function setSetDefaultsRef(fn: (forceDefault?: boolean) => void) {
    setDefaultsRef = fn;
}
function setDefaults(forceDefault?: boolean) {
    if (!setDefaultsRef) {
        throw new Error("StorageHelper.setDefaults used before setSetDefaultsRef() was called");
    }
    setDefaultsRef(forceDefault);
}

export function extractHHVars(dataToSave: Record<string, any>,extractLog = false,extractTemp=true,extractSettings=true)
{
    const currentStorageName = getStoredValue(HHStoredVarPrefixKey+SK.settPerTab) === "true" ? "sessionStorage" : "localStorage";
    for (const i of Object.keys(HHStoredVars))
    {
        const varType = (HHStoredVars as any)[i].HHType;
        if (!((varType === "Setting" && extractSettings) || (varType === "Temp" && extractTemp))) continue;
        const storageType = (HHStoredVars as any)[i].storage;
        const storageName = storageType === 'Storage()' ? currentStorageName : storageType;
        if (i !== HHStoredVarPrefixKey + TK.Logging)
        {
            // A key that was never written comes back undefined, and
            // JSON.stringify drops undefined values -- so the key vanished
            // from the export and "this never happened" could not be told
            // from "this is not exported". Measured on a 16 h debug log: 243
            // of the 285 registered keys were in the file, the other 42 were
            // invisible, among them blockFailureCount and blockAutoDisabled,
            // which is exactly what one looks for after a block aborts.
            const value = getStoredValue(i);
            dataToSave[storageName + "." + i] = value === undefined ? null : value;
        }
    }
    if (extractLog)
    {
        // The shape every debug-log reader expects.
        dataToSave[HHStoredVarPrefixKey+TK.Logging] = readLogAsObject();
    }
    return dataToSave;
}

export function saveHHVarsSettingsAsJSON() {
    const dataToSave: Record<string, any> = {};
    extractHHVars(dataToSave, false, false, true);
    const name = 'HH_SaveSettings_' + nowMs() + '.json';
    const a = document.createElement('a');
    a.download = name;
    a.href = URL.createObjectURL(new Blob([JSON.stringify(dataToSave)], { type: 'application/json' }));
    a.click();
}

export function migrateHHVars()
{
    // Custom-prefix migration: when the user runs a forked build with a
    // non-default HHStoredVarPrefixKey and "HHAuto_"-prefixed settings are
    // still in storage, copy each registered key from the old slot to the
    // active prefix.
    //
    // HHStoredVarPrefixKey is hardcoded to "HHAuto_" in
    // src/config/HHStoredVars.ts, so this body is dormant. It is kept because
    // flipping the prefix is the mechanism for multi-account isolation, the
    // cost is one early-return check per script start, and enabling the custom
    // prefix without this migration would cost every upgrading user their
    // settings on the next reload. Remove it with the multi-account feature,
    // not before.
    if(HHStoredVarPrefixKey === 'HHAuto_' || !haveHHAutoSettings()) return;
    for (const newKey of Object.keys(HHStoredVars))
    {
        const oldKeys = newKey.replace(HHStoredVarPrefixKey, 'HHAuto_');
        const storageItem = getStorageItem((HHStoredVars as any)[newKey].storage);
        const itemValue = storageItem[oldKeys];
        storageItem.removeItem(oldKeys);
        // Preserve the value if it is set at all -- including the empty string
        // and "0", which are falsy in JS but legitimate stored values for some
        // toggles. Only skip when the old slot was never populated.
        if (itemValue !== undefined && itemValue !== null) {
            setStoredValue(newKey, itemValue);
        }
    }
}

function haveHHAutoSettings() {
    let have = false;
    have = have || Object.keys(localStorage).some((key) => key.startsWith("HHAuto_"));
    have = have || Object.keys(sessionStorage).some((key) => key.startsWith("HHAuto_"));
    return have;
}

function getUserHHStoredVarDefault(inVarName: string)
{
    const currentDefaults = getStoredJSON<any>(HHStoredVarPrefixKey+SK.saveDefaults, null);
    if (currentDefaults !== null && currentDefaults[inVarName] !== undefined)
    {
        return currentDefaults[inVarName];
    }
    return null;
}

export function saveHHStoredVarsDefaults()
{
    const dataToSave: Record<string, any> = {};
    getMenuValues();
    extractHHVars(dataToSave, false, false, true);
    const savedHHStoredVars: Record<string, any> = {};
    for (const i of Object.keys(dataToSave))
    {
        const variableName = i.split(".")[1];
        if (variableName !== HHStoredVarPrefixKey+SK.saveDefaults && (HHStoredVars as any)[variableName].default !== dataToSave[i])
        {
            savedHHStoredVars[variableName] = dataToSave[i];
        }
    }
    setStoredValue(HHStoredVarPrefixKey+SK.saveDefaults, JSON.stringify(savedHHStoredVars));
    logHHAuto("HHStoredVar defaults saved !");
}

export function setHHStoredVarToDefault(inVarName: string)
{
    const entry = (HHStoredVars as any)[inVarName];
    if (entry === undefined)
    {
        logHHAuto("HHStoredVar "+inVarName+" doesn't exist.");
        return;
    }
    if (entry.default === undefined || entry.storage === undefined)
    {
        logHHAuto("HHStoredVar "+inVarName+" either have no storage or default defined.");
        return;
    }
    const storageItem = getStorageItem(entry.storage);
    const userDefinedDefault = getUserHHStoredVarDefault(inVarName);
    // Null-check first, then validate: avoids running a regex against
    // the literal string "null" (JavaScript coerces null to "null"
    // when fed to RegExp.test). The previous implementation worked by
    // accident through the userDefinedDefault !== null guard, but the
    // ordering was fragile -- a refactor that simplified the guard
    // could re-introduce the issue.
    if (userDefinedDefault !== null
        && (entry.isValid === undefined || entry.isValid.test(userDefinedDefault)))
    {
        logHHAuto("HHStoredVar "+inVarName+" set to user default value : "+userDefinedDefault);
        storageItem[inVarName] = userDefinedDefault;
    }
    else
    {
        logHHAuto("HHStoredVar "+inVarName+" set to default value : "+entry.default);
        storageItem[inVarName] = entry.default;
    }
}

export function getHHStoredVarDefault(inVarName: string)
{
    if ((HHStoredVars as any)[inVarName] !== undefined)
    {
        if ((HHStoredVars as any)[inVarName].default !== undefined)
        {
            return (HHStoredVars as any)[inVarName].default;
        }
        else
        {
            logHHAuto("HHStoredVar "+inVarName+" have no default defined.");
        }
    }
    else
    {
        logHHAuto("HHStoredVar "+inVarName+" doesn't exist.");
    }
}

export function debugDeleteAllVars()
{
    // Iterate the registry instead of duplicating the "Setting_" /
    // "Temp_" prefix convention here. Routing through deleteStoredValue
    // keeps the cleanup honest: any key that getStoredValue/setStored
    // Value would honour is in scope, anything else is intentionally
    // out of scope (e.g. game-side localStorage entries the script
    // does not own). TK.Logging is skipped so the debug-delete button leaves a
    // usable log behind. The log itself lives in the logStore ring, whose chunk
    // keys are deliberately not in the registry, so this loop cannot reach them
    // either; the skip only spares that one key.
    const loggingKey = HHStoredVarPrefixKey + TK.Logging;
    for (const key of Object.keys(HHStoredVars))
    {
        if (key === loggingKey) continue;
        deleteStoredValue(key);
    }
    logHHAuto('Deleted all script vars.');
}


export function debugDeleteTempVars()
{
    // Snapshot Settings BEFORE wiping. extractHHVars serialises each
    // key as "<currentStorageName>.<varName>" using the active
    // settPerTab value. After debugDeleteAllVars + setDefaults(true)
    // settPerTab is back to its registry default, which may not match
    // the user's preference. Rather than restoring into the snapshot's
    // bucket (which would write into the wrong storage), we restore
    // each value via setStoredValue, which routes through the registry
    // and respects the post-reset settPerTab automatically.
    const dataToSave: Record<string, any> = {};
    extractHHVars(dataToSave, false, false, true);

    debugDeleteAllVars();
    setDefaults(true);

    for (const compoundKey of Object.keys(dataToSave))
    {
        const variableName = compoundKey.split(".")[1];
        // Same reason as in the config importer: extractHHVars marks a
        // never-written key with null, and setStoredValue would turn that into
        // the string "null" in Web Storage (#1846). Leave the key unset -- the
        // setDefaults(true) call above has already put the default in place.
        if (dataToSave[compoundKey] === null || dataToSave[compoundKey] === undefined)
        {
            continue;
        }
        logHHAuto(compoundKey + ':' + dataToSave[compoundKey]);
        setStoredValue(variableName, dataToSave[compoundKey]);
    }
}


// The collect lists that pick from the generic reward pool. Sultry Mysteries
// picks from a pool of its own -- "progressions" means keys there -- so its
// list takes no part in "copy to all".
const GENERIC_COLLECT_LISTS = [
    "Setting_autoSeasonCollectablesList", "Setting_autoPentaDrillCollectablesList", "Setting_autoFreeBundlesCollectablesList",
    "Setting_autodpEventCollectablesList", "Setting_autoLivelySceneEventCollectablesList", "Setting_autoSeasonalEventCollectablesList",
    "Setting_autoPoVCollectablesList", "Setting_autoPoGCollectablesList", "Setting_autoPoACollectablesList", "Setting_autoDailyGoalsCollectablesList",
].map(key => HHStoredVarPrefixKey + key);

export function getAndStoreCollectPreferences(inVarName: string, inPopUpText = getTextForUI("menuCollectableText","elementText"), inRewardsListName = "possibleRewardsList")
{
    createPopUpCollectables();
    // Plain checkboxes, the whole label clickable: the animated switches of
    // the settings panel were slow to work through twenty-odd entries.
    // "Toggle All" inverts every box. "All but XP" only shows for a pool that
    // has XP, "Copy to all" only in a list of GENERIC_COLLECT_LISTS.
    function createPopUpCollectables()
    {
        // Features with their own reward pool (Sultry Mysteries) pass their
        // own list name instead of the generic one.
        const possibleRewards = ConfigHelper.getHHScriptVars(inRewardsListName);
        const rewardsToCollect = getStoredArray<string>(inVarName);
        let menuCollectables = '<div class="HHAutoScriptMenu HHCollectables">'
        +    '<p>'+inPopUpText+'</p>'
        +    '<div class="HHCollectablesGrid">';
        for (const currentItem of Object.keys(possibleRewards))
        {
            const checkedBox = rewardsToCollect.includes(currentItem)?"checked":"";
            menuCollectables+='<label class="HHCollectablesItem"><input id="'+currentItem+'" class="menuCollectablesItem" type="checkbox" '+checkedBox+'><span>'+possibleRewards[currentItem]+'</span></label>';
        }
        const canApplyToAll = GENERIC_COLLECT_LISTS.includes(inVarName);
        menuCollectables+='</div>'
        +    '<div class="HHCollectablesButtons">'
        +       '<button id="toggleCollectables" class="myButton" type="button">Toggle All</button>'
        +       (possibleRewards.xp ? '<button id="collectAllButXp" class="myButton" type="button">'+getTextForUI("collectAllButXp","elementText")+'</button>' : '')
        +       (canApplyToAll ? '<button id="collectApplyToAll" class="myButton" type="button" title="'+getTextForUI("collectApplyToAll","tooltip")+'">'+getTextForUI("collectApplyToAll","elementText")+'</button>' : '')
        +       '<span id="collectApplyToAllDone"></span>'
        +    '</div>'
        +  '</div>';
        fillHHPopUp("menuCollectable",getTextForUI("menuCollectable","elementText"),menuCollectables);
        const allInputs = document.querySelectorAll<HTMLInputElement>("#HHAutoPopupGlobalPopup.menuCollectable .menuCollectablesItem");
        allInputs.forEach(currentInput => currentInput.addEventListener("change",getSelectedCollectables));
        document.getElementById("toggleCollectables")?.addEventListener("click", () => {
            allInputs.forEach(currentInput => { currentInput.checked = !currentInput.checked; });
            getSelectedCollectables();
        });
        document.getElementById("collectAllButXp")?.addEventListener("click", () => {
            allInputs.forEach(currentInput => { currentInput.checked = currentInput.id !== 'xp'; });
            getSelectedCollectables();
        });
        document.getElementById("collectApplyToAll")?.addEventListener("click", () => {
            const selection = getSelectedCollectables();
            const others = GENERIC_COLLECT_LISTS.filter(key => key !== inVarName);
            others.forEach(key => setStoredValue(key, JSON.stringify(selection)));
            const done = document.getElementById("collectApplyToAllDone");
            if (done) done.textContent = getTextForUI("collectAppliedToAll","elementText").replace('{n}', String(others.length));
        });
    }

    function getSelectedCollectables()
    {
        const collectablesList: string[] = [];
        document.querySelectorAll("#HHAutoPopupGlobalPopup.menuCollectable .menuCollectablesItem").forEach(currentInputElement =>
                                                                                                           {
            const currentInput = <HTMLInputElement> currentInputElement;
            if (currentInput.checked)
            {
                collectablesList.push(currentInput.id);
            }
        });
        setStoredValue(inVarName, JSON.stringify(collectablesList));
        return collectablesList;
    }
}
