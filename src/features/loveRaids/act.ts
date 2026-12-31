// act.ts -- goes to the raid page, stores its raids and plans the next visit.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { checkTimer, clearTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import type { LoveRaid } from "../../game/LoveRaid";
import { removeAdHeight } from "../../game/loveRaidsPage";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { storeRaids } from "../../mechanics/loveRaids";
import { readRaids } from "./read";

// The page is read once per page load. When a visit is due after that, the block
// loads it again.
let isReadUsedUp = false;
let isAdHeightRemoved = false;

const waitAnHour = () => setTimer("nextLoveRaidTime", randomInterval(3600, 4000));

function findSoonest(raids: LoveRaid[], key: "seconds_until_event_end" | "seconds_until_event_start"): number {
    const [soonest] = [...raids].sort((a, b) => a[key] - b[key]);
    return soonest ? soonest[key] : Infinity;
}

function updateRaids(): void {
    try {
        const raids = readRaids("ongoing");
        // The season fights for the girl of its raid, so it need not wait.
        const isSeasonWanted = raids.some((raid) => raid.raid_module_type === "season" && raid.shards_left > 0);
        if (isSeasonWanted && !checkTimer("nextSeasonTime")) clearTimer("nextSeasonTime");
        storeRaids(raids);

        const secondsToChange = Math.min(
            findSoonest(raids, "seconds_until_event_end"),
            findSoonest(readRaids("upcoming"), "seconds_until_event_start"));
        if (Number.isFinite(secondsToChange)) setTimer("nextLoveRaidTime", secondsToChange + randomInterval(10, 300));
        else waitAnHour();
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR during Love raid run: ${message}, retry in 1h`);
        waitAnHour();
    }
}

/**
 * False after reading: that takes no action, and the blocks after this one get
 * their turn. A page that has been read is loaded again: its times are
 * those of the page load, so a raid that has ended since still counts as running.
 */
export function visitRaidPage(): boolean {
    if (isReadUsedUp || getPage() !== ConfigHelper.getHHScriptVars("pagesIDLoveRaid")) {
        logHHAuto("Switching to Love raid screen.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDLoveRaid"));
        return true;
    }
    isReadUsedUp = true;
    updateRaids();
    return false;
}

/** On every tick on the raid page, whether raids are switched on or not. */
export function handleRaidPage(): void {
    if (!isAdHeightRemoved) {
        isAdHeightRemoved = true;
        removeAdHeight();
    }
    if (isReadUsedUp || !checkTimer("nextLoveRaidTime")) return;
    isReadUsedUp = true;
    updateRaids();
}
