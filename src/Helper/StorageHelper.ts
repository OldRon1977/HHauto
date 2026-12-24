// StorageHelper.ts
//
// Abstraction layer over browser localStorage and sessionStorage for
// persisting all HHAuto settings and temporary state. Every stored
// variable is registered in HHStoredVars (config/HHStoredVars.ts) with
// a storage type, default value, and optional validation regex.
//
// IMPORTANT: getStoredValue / setStoredValue / deleteStoredValue ONLY
// work for keys that are registered in HHStoredVars. Unregistered keys
// are silently dropped on write and return undefined on read — no error,
// no log, just a no-op. A new SK/TK entry in StorageKeys.ts MUST also be
// declared with defineState (core/state/defineState.ts), otherwise nothing
// will be persisted.
//
// Key design decisions:
//   - Settings use localStorage (survive tab close); temp vars use
//     sessionStorage (reset per session) unless the user enables
//     per-tab isolation (settPerTab), which puts everything in session.
//   - All keys are prefixed (HHStoredVarPrefixKey) to avoid collisions
//     with game data in the same storage.
//   - Write errors (storage full) trigger a log cleanup and one retry.
//   - migrateHHVars copies settings over to a custom key prefix; dormant
//     while the prefix is hardcoded, see its comment.
//
// Also provides export/import of settings as JSON files and a popup
// for selecting which reward types to auto-collect.
//
// External callers MUST use getStoredValue / setStoredValue /
// deleteStoredValue / getStoredJSON / getStoredArray. Direct access to
// localStorage or sessionStorage is reserved for the storage adapter
// itself, the ForbiddenBackoff backoff path (it must not import HHStoredVars,
// which would pull it into an import cycle where a binding can still be
// uninitialised at load), and game-side state that the script does not own
// (e.g. localStorage.sort_by, set by the game's harem UI). Anything
// else is a bypass that defeats the registry, kobanUsing master-switch,
// and quota-retry contracts.
//
// Used by: Every module and helper in the project.
import { nowMs } from "../core/clock";
import { fillHHPopUp } from "../Utils/HHPopup";
import { logHHAuto } from "../core/log/log";
import { safeJsonParse } from "../Utils/Utils";
import { clearLog, dropOldestChunks, readLogAsObject } from "../core/log/logStore";
import { HHStoredVarPrefixKey, HHStoredVars } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { ConfigHelper } from "./ConfigHelper";
// Import from the leaf module directly (not the HHMenuHelper facade) so this
// helper does not join HHMenuHelper's import cycles (ARCH-001).
import { getMenuValues } from "./menu/MenuSettings";
import { getTextForUI } from "./LanguageHelper";
import { setStateStore } from "../core/state/defineState";

// The handles defineState returns read and write through the functions below,
// so they follow the same rules as every string-keyed access.
setStateStore({ read: getStoredValue, write: setStoredValue, remove: deleteStoredValue });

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

/**
 * Parse a stored JSON value, falling back to defaultValue.
 *
 * The fallback covers a MISSING key and BROKEN JSON -- nothing else. T is
 * erased at runtime, so a stored "null", "5" or "{}" parses successfully and
 * is handed back as-is, whatever the annotation claims. For array-typed
 * settings use getStoredArray, which checks; #1846 was a <string[]> read that
 * returned null and threw on the next .includes().
 */
export function getStoredJSON<T>(key: string, defaultValue: T, reviver?: (key: string, value: any) => any): T {
    const val = getStoredValue(key);
    if (val === undefined || val === null) return defaultValue;
    return safeJsonParse(val, defaultValue, reviver);
}

/**
 * Array-typed settings read back through a runtime check.
 *
 * getStoredJSON hands back whatever JSON.parse produced -- the type
 * parameter is erased at runtime. The stored text "null" parses fine, so a
 * <string[]> annotation can still yield null, and the next .includes() throws
 * (#1846). That "null" is not only a hand-edited config: extractHHVars
 * serialises never-written keys as null on purpose and saveHHVarsSettingsAsJSON
 * exports them that way. The current writers skip null, but profiles carrying
 * it are still out there, so the read stays guarded.
 */
export function getStoredArray<T>(key: string): T[] {
    const parsed = getStoredJSON<unknown>(key, []);
    return Array.isArray(parsed) ? parsed as T[] : [];
}

/**
 * Returns the active "default" storage based on the settPerTab toggle.
 * When settPerTab is "true", per-tab isolation is on: every Storage()
 * key lives in sessionStorage and is therefore tab-local.
 *
 * IMPORTANT side-effect of toggling settPerTab at runtime: existing
 * Storage()-typed values do NOT migrate between localStorage and
 * sessionStorage. Settings recorded under one mode become invisible
 * (defaults take over) when the user flips to the other mode and
 * reappear when they flip back. This is intentional -- per-tab mode
 * is supposed to start fresh -- but it is not currently surfaced to
 * the user in the menu UI.
 */
function getStorage(): Storage
{
    return getStoredValue(HHStoredVarPrefixKey+SK.settPerTab) === "true" ? sessionStorage : localStorage;
}

export function getStoredValue(inVarName: string): any
{
    if (!HHStoredVars.hasOwnProperty(inVarName)) return undefined;
    const storedValue = getStorageItem((HHStoredVars as any)[inVarName].storage)[inVarName];
    if (!(HHStoredVars as any)[inVarName].kobanUsing) return storedValue;
    // Check main switch for spending Koban via a direct storage read,
    // NOT recursion via getStoredValue, to avoid an infinite call stack
    // if Setting_spendKobans0 itself were ever (accidentally) registered
    // with kobanUsing: true. The master switch is itself a Storage()
    // entry so we route through getStorageItem with its registered type.
    const masterKey = HHStoredVarPrefixKey + SK.spendKobans0;
    const masterEntry = (HHStoredVars as any)[masterKey];
    const masterValue = masterEntry ? getStorageItem(masterEntry.storage)[masterKey] : undefined;
    return masterValue === "true" ? storedValue : "false";
}

export function deleteStoredValue(inVarName: string)
{
    if (HHStoredVars.hasOwnProperty(inVarName))
    {
        getStorageItem((HHStoredVars as any)[inVarName].storage).removeItem(inVarName);
    }
}

/**
 * Make room after a storage write was refused.
 *
 * `full` is the caller's second attempt. The first one only sacrifices the
 * oldest chunks of the log ring: the failing write is a few hundred bytes,
 * two chunks are 256 KB, and the log is what a bug report is written from.
 * Measured on a real session -- one quota error on an unrelated key at 09:34
 * left a log that began at 09:34, five hours short of the run it documented.
 * Only when that frees nothing, or when the retry fails as well, does the
 * whole ring go. The league opponent cache, usually the largest temp value
 * after the log, goes every time.
 *
 * Called from setStoredValue's quota-error path, so this function MUST NOT
 * write to storage itself -- only delete. A write here would hit the same
 * full storage, throw again and recurse through setStoredValue's catch. The
 * console gets a one-line breadcrumb instead.
 */
export function cleanLogsInStorage(full = false) {
    const sizeBefore = getLocalStorageSize();
    let what: string;
    if (full) {
        clearLog();
        what = 'the whole log ring';
    } else {
        const dropped = dropOldestChunks();
        if (dropped > 0) {
            what = `the ${dropped} oldest log chunk(s)`;
        } else {
            // Only the chunk being written to is left, so there is nothing
            // older to give: the partial path would free nothing and the
            // caller's retry would fail for the same reason.
            clearLog();
            what = 'the whole log ring (nothing older to drop)';
        }
    }
    deleteStoredValue(HHStoredVarPrefixKey + TK.LeagueOpponentList);
    console.log(`HHAuto: cleanLogsInStorage cleared ${what} and TK.LeagueOpponentList; storage size before clean ${sizeBefore}`);
}

export function setStoredValue(inVarName: string, inValue: any, retry: boolean=false)
{
    if (!HHStoredVars.hasOwnProperty(inVarName)) return;
    try {
        getStorageItem((HHStoredVars as any)[inVarName].storage)[inVarName] = inValue;
    } catch (e) {
        // Robust catch: destructuring `{ errName, message }` from a
        // non-Error throw (primitive, plain object missing those keys)
        // would throw a TypeError out of setStoredValue itself --
        // catastrophic in the AutoLoop hot-loop where this runs >100x
        // per tick. Coerce to a string message instead.
        const message = (e instanceof Error) ? e.message : String(e);
        // First attempt: give up the oldest log chunks only. The retry (retry
        // === true) is the one that clears the ring, so a single quota error
        // no longer costs the whole log.
        cleanLogsInStorage(retry);
        logHHAuto(`ERROR: Can't save value in storage for ${inVarName} (${message}), ${retry?'user storage need to be cleaned':'retry...'}`);
        if (!retry) setStoredValue(inVarName, inValue, true);
    }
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

export function getStorageItem(inStorageType: string): Storage
{
    switch (inStorageType)
    {
        case 'localStorage':
            return localStorage;
        case 'sessionStorage':
            return sessionStorage;
        case 'Storage()':
            return getStorage();
        default:
            return localStorage;
    }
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
    SK.autoSeasonCollectablesList, SK.autoPentaDrillCollectablesList, SK.autoFreeBundlesCollectablesList,
    SK.autodpEventCollectablesList, SK.autoLivelySceneEventCollectablesList, SK.autoSeasonalEventCollectablesList,
    SK.autoPoVCollectablesList, SK.autoPoGCollectablesList, SK.autoPoACollectablesList, SK.autoDailyGoalsCollectablesList,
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

/**
 * What the two web storages hold, and how much of it is this script's.
 *
 * getLocalStorageSize() sums localStorage AND sessionStorage over every key,
 * the game's included, and reports one number under a name that reads like
 * HHAuto's own footprint. Beside a quota error that number points at the wrong
 * culprit: measured on a real debug log, 9,867 KB were reported while the
 * registered HHAuto keys came to 50 KB and the log ring to ~5.3 MB -- the
 * remaining ~4.5 MB belonged to the game and appears nowhere in the export,
 * because extractHHVars only walks registered keys.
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
            if (key.startsWith(HHStoredVarPrefixKey)) mine += n;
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