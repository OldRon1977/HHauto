// haremSize.ts
//
// How many girls the player owns. The unlock conditions of Place of Power and
// Path of Attraction ask for it, Troll checks a girl list against it, and the
// pipeline walks to the waifu page when the stored number is too old.
//
// Only the waifu page and the team-edit page list the owned girls, so the
// number is stored there (updateHaremSize) and read everywhere else.
//
// Declares the stored number. app/stateSetup.ts loads this file, so that
// it is registered whoever else imports it.
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { jsonType } from "../core/state/stateTypes";
import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { getPage } from "../game/PageHelper";

const haremSize = defineState({
    key: "Temp_HaremSize",
    kind: "cache",
    // count_date is a time in ms.
    type: jsonType((value): value is { count: number, count_date: number } =>
        typeof value === "object" && value !== null
        && "count" in value && typeof value.count === "number"
        && "count_date" in value && typeof value.count_date === "number"),
    storage: "localStorage",
    isValid: /{"count":(\d)+,"count_date":(\d)+}/,
});

/** The stored number of owned girls, 0 when none is stored. */
export function readStoredHaremSize(): number {
    return haremSize.read()?.count ?? 0;
}

/** True when the number was stored longer ago than this, or never. */
export function isHaremSizeOlderThan(seconds: number): boolean {
    return (haremSize.read()?.count_date ?? 0) < nowMs() - seconds * 1000;
}

/**
 * How many girls the player owns. Feeds the ten-girl condition of Place of
 * Power and Path of Attraction (featureGate.ts).
 *
 * `girlsDataList` must not answer: on the harem page it lists every known
 * girl. Measured there: 24 entries on an account owning 9. Filtering them is
 * not possible either -- those records carry no `shards`, `level` or
 * `graded`, only catalogue data, so a known girl is indistinguishable from an
 * owned one there.
 *
 * Only the two pages that hand out full owned records may answer:
 * `girls_data_list` on the waifu page (9 entries, every one `shards` 100) and
 * `availableGirls` on the team-edit page.
 *
 * Everything else falls through to the salary list and then to 0.
 * Under-counting is the safe direction here: a feature that stays locked one
 * refresh longer costs nothing, while a count that is too high sends the run
 * to a page the account cannot use.
 */
export function readGirlCount(): number {
    const stored = readStoredHaremSize();
    if (stored !== 0) return stored;

    const page = getPage();
    let ownedList = null;
    if (page === ConfigHelper.getHHScriptVars("pagesIDWaifu")) {
        ownedList = getHHVars("girls_data_list", false);
    } else if (page === ConfigHelper.getHHScriptVars("pagesIDEditTeam")) {
        ownedList = getHHVars("availableGirls", false);
    }
    const owned = ownedList ? Object.values(ownedList).length : 0;
    if (owned !== 0) return owned;

    return (getHHVars("shared.GirlSalaryManager.girlsListSec") as unknown[] | null)?.length || 0;
}

/**
 * Stores the number of girls the open page lists; does nothing on a page
 * without such a list.
 *
 * The timer alone made a young harem invisible for a day. Measured: the cache
 * held 3 from that morning while the waifu page in front of it listed 13, and
 * the ten-girl condition reads the cache first -- so an account that had
 * already earned those features would have waited out the day.
 *
 * A count larger than the cached one is taken straight away. It cannot come
 * from the truncated list that issue #1864 was about: that hazard is a list
 * *shorter* than the harem overwriting a good snapshot, and a shorter list
 * fails this test. Shrinking still waits for the timer.
 */
export function updateHaremSize(): void {
    const girlList = (getHHVars("girls_data_list", false) || getHHVars("availableGirls", false)) as object | null;
    if (girlList === null) return;

    const count = Object.keys(girlList).length;
    if (isHaremSizeOlderThan(ConfigHelper.getHHScriptVars("HaremMinSizeExpirationSecs"))
        || count > readStoredHaremSize()) {
        haremSize.write({ count, count_date: nowMs() });
        logHHAuto("Harem size updated to : " + count);
    }
}
