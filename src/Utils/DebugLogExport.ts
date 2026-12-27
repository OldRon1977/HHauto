/**
 * One-click debug log export.
 *
 * Bundles all stored settings, browser info, and log entries into a
 * downloadable JSON file for sharing in bug reports.
 */

import { nowMs } from "../core/clock";
import { exportAllValues } from "../core/state/storedValues";
import { getLocalStorageSize, getStorageBreakdown } from "../core/storage/storageSize";
import { getBrowserData } from "./BrowserUtils";

/** "Europe/Berlin, UTC+02:00": the zone the log's local dates are in. */
export function describeTimeZone(at: Date): string {
    const offsetMin = -at.getTimezoneOffset();
    const sign = offsetMin >= 0 ? "+" : "-";
    const abs = Math.abs(offsetMin);
    const offset = `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
    let name = "";
    try { name = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { /* no Intl */ }
    return name ? `${name}, ${offset}` : offset;
}

/**
 * Bundle all HHAuto settings, browser info, script version, and the
 * stored log into a JSON file, then trigger a browser download.
 *
 * The resulting file can be attached to bug reports so developers
 * can reproduce issues without asking the user for each detail.
 */
export function saveHHDebugLog()
{
    var dataToSave: Record<string, any> = {}

    var name='HH_DebugLog_'+nowMs()+'.log';
    dataToSave['HHAuto_browserVersion']=getBrowserData(window.navigator || navigator);
    dataToSave['HHAuto_scriptHandler']=GM_info.scriptHandler+' '+GM_info.version;
    dataToSave['HHAuto_version']=GM_info.script.version;
    dataToSave['HHAuto_HHSite']=window.location.origin;
    // The log's dates are the player's local time without a zone; this says
    // which one, so a line can be matched against server times and UTC.
    dataToSave['HHAuto_timeZone']=describeTimeZone(new Date(nowMs()));
    dataToSave['HHAuto_storageSize'] = getLocalStorageSize();
    // The line above sums both storages over every key, the game's included,
    // under a name that reads like this script's own footprint. The breakdown
    // says which part is whose, so a quota error is not pinned on HHAuto by
    // default.
    dataToSave['HHAuto_storageBreakdown'] = getStorageBreakdown();
    Object.assign(dataToSave, exportAllValues());
    const a = document.createElement('a')
    a.download = name
    a.href = URL.createObjectURL(new Blob([JSON.stringify(dataToSave, null, 2)], {type: 'application/json'}))
    a.click()
}
