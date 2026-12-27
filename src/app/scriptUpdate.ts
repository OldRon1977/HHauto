// scriptUpdate.ts -- what happens on the first start after an update.
//
// Issue #1784: some updates leave stale timers and rotation state behind that
// make the loop misbehave, so the temporary values are deleted once per new
// version and built up again. The settings stay.
import { lastRunVersion } from "../core/lastRunVersion";
import { logHHAuto } from "../core/log/log";
import { getStoredValue } from "../core/storage/storage";

/**
 * Deletes the temporary values when another version ran last. Has to run before
 * the defaults are set: the caller's deleteTempValues sets them itself.
 */
export function resetAfterUpdate(deleteTempValues: () => void): void {
    const version = GM.info.script.version;
    // By key: on a first start nothing is stored yet, and the log line says
    // "undefined" instead of the default.
    const previousVersion = getStoredValue(lastRunVersion.key);
    if (previousVersion == version) return;
    logHHAuto(`New script version detected from ${previousVersion} to ${version}`);
    // Before the deletion as well: should it fail, the next page load does not
    // try again.
    lastRunVersion.write(version);
    deleteTempValues();
    // The deletion has reset the version too. Without this line every page load
    // would find a new version and delete again.
    lastRunVersion.write(version);
}
