// versionPopup.ts -- when a popup that belongs to one version of the script opens.
//
// It opens on every page load of that version until the player closes it or
// has asked to be reminded too often. A new version starts from zero.
//
// Used by: newsPopup.ts, surveyPopup.ts
import type { State } from "../core/state/defineState";

const NO_VERSION = "0";

export interface VersionPopup {
    /** The one version it opens in, "0" for none. */
    version: string;
    /** Infinity for no limit. */
    maxReminders: number;
    /** The version it was closed in, "0" for none. */
    closedInVersion: State<string>;
    reminderCount: State<number>;
}

/** Forgets on the way what the player did with the popup of an older version. */
export function isVersionPopupDue(popup: VersionPopup): boolean {
    if (popup.version === NO_VERSION || GM.info.script.version !== popup.version) return false;

    const closedIn = popup.closedInVersion.read();
    if (closedIn === popup.version) return false;
    if (closedIn !== NO_VERSION) {
        popup.closedInVersion.write(NO_VERSION);
        popup.reminderCount.write(0);
    }
    return countRemindersLeft(popup) > 0;
}

export function countRemindersLeft(popup: VersionPopup): number {
    return popup.maxReminders - popup.reminderCount.read();
}

/** Returns "1/3", for the log. */
export function countReminder(popup: VersionPopup): string {
    const count = popup.reminderCount.read() + 1;
    popup.reminderCount.write(count);
    return `${count}/${Number.isFinite(popup.maxReminders) ? popup.maxReminders : "∞"}`;
}

export function closeForThisVersion(popup: VersionPopup): void {
    popup.closedInVersion.write(popup.version);
}
