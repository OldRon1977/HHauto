// debugLogFile.ts -- the file a player attaches to a bug report: the browser,
// the script, every stored value and the log, so that nobody has to ask for
// each detail.
import { nowMs } from "../core/clock";
import { exportAllValues } from "../core/state/storedValues";
import { getLocalStorageSize, getStorageBreakdown } from "../core/storage/storageSize";
import { readPageOrigin } from "../game/pageLoad";
import { readBrowserName } from "./browserName";
import { downloadFile } from "./downloadFile";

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

/** Offers the debug log as a download. */
export function saveDebugLog(): void {
    const name = `HH_DebugLog_${nowMs()}.log`;
    const content: Record<string, unknown> = {
        HHAuto_browserVersion: readBrowserName(window.navigator),
        HHAuto_scriptHandler: `${GM_info.scriptHandler} ${GM_info.version}`,
        HHAuto_version: GM_info.script.version,
        HHAuto_HHSite: readPageOrigin(),
        // The log's dates are the player's local time without a zone; this says
        // which one, so a line can be matched against server times and UTC.
        HHAuto_timeZone: describeTimeZone(new Date(nowMs())),
        HHAuto_storageSize: getLocalStorageSize(),
        // The line above sums both storages over every key, the game's included,
        // under a name that reads like this script's own footprint. The breakdown
        // says which part is whose, so a quota error is not pinned on HHAuto by
        // default.
        HHAuto_storageBreakdown: getStorageBreakdown(),
    };
    Object.assign(content, exportAllValues());
    downloadFile(name, JSON.stringify(content, null, 2), "application/json");
}
