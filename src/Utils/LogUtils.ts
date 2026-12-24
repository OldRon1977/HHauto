/**
 * Logging and debug-export utilities for HHAuto.
 *
 * Log entries are persisted by LogStore, a ring of text chunks in
 * sessionStorage, so the automation history survives the constant page
 * reloads. Writing a line costs an array push; the ring is flushed in
 * batches and shrinks by itself when the browser runs out of room (see
 * LogStore for why the old single-JSON-object buffer had to go).
 *
 * Also provides a one-click debug log exporter that bundles all stored
 * settings, browser info, and log entries into a downloadable JSON file
 * for sharing in bug reports.
 */

import { nowMs } from "../core/clock";
import { deleteStoredValue, extractHHVars, getLocalStorageSize, getStorageBreakdown } from "../Helper/StorageHelper";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { TK } from "../config/StorageKeys";
import { getBrowserData } from "./BrowserUtils";
import { appendLog, clearLog, dropOldestChunks } from './LogStore';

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

// Called before every line is written. The pipeline logger uses it to write
// out the lines it holds back for a run in progress (PipeLogger.flushHeld), so
// they stay in front of the line that follows. A setter, because PipeLogger
// imports this module and not the other way round.
let beforeLogHook: (() => void) | null = null;
export function setBeforeLogHook(hook: (() => void) | null): void { beforeLogHook = hook; }

/**
 * Write a timestamped log entry to both the browser console and persistent
 * storage. Automatically detects the calling function name from the stack
 * trace and uses it as part of the log key.
 *
 * Accepts any number of arguments: a single string is stored as-is;
 * objects are JSON-serialized with circular-reference protection.
 *
 * The line goes to LogStore, which batches writes into a ring of text
 * chunks and drops the oldest chunk when the browser runs out of room.
 * Duplicate keys within the same millisecond get a numeric suffix when the
 * export is rebuilt.
 */
export function logHHAuto(...args: any[])
{
    if (beforeLogHook !== null) beforeLogHook();

    const stackTrace = (new Error()).stack || '';
    let match: any
    const regExps = [/at Object\.([\w_.]+) \((\S+)\)/, /\n([\w_.]+)@(\S+)/, /\)\n    at ([\w_.]+) \((\S+)\)/];
    regExps.forEach(element => {
        if(!(match && match.length >= 2)) match = stackTrace.match(element);
    });
    if(!(match && match.length >= 2)) match = ['Unknown','Unknown'];

    const callerName = match[1];

    const currDate = new Date(nowMs());
    // The console keeps the readable stamp; storage gets the compact one.
    const prefix = currDate.toLocaleString()+"."+String(currDate.getMilliseconds()).padStart(3, "0")+":"+callerName;
    var text:any;

    // JSON.stringify replacer that tracks seen objects to avoid
    // "Converting circular structure to JSON" errors.
    const getCircularReplacer = () => {
        const seen = new WeakSet();
        return (key: string, value: any) => {
            if (typeof value === 'object' && value !== null) {
                if (seen.has(value)) {
                    return;
                }
                seen.add(value);
            }
            return value;
        };
    };
    if (args.length === 1)
    {
        if (typeof args[0] === 'string' || args[0] instanceof String)
        {
            text = args[0];
        }
        else
        {
            text = JSON.stringify(args[0], getCircularReplacer(), 2);
        }
    }
    else
    {
        text = JSON.stringify(args, getCircularReplacer(), 2);
    }
    console.log(prefix + ":" + text);
    appendLog(currDate.getTime(), callerName, text);

}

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
    extractHHVars(dataToSave,true);
    const a = document.createElement('a')
    a.download = name
    a.href = URL.createObjectURL(new Blob([JSON.stringify(dataToSave, null, 2)], {type: 'application/json'}))
    a.click()
}