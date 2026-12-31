// pageStart.ts -- what the script does once per page load, besides its menu.
//
// boot.ts has found the game and a logged-in player. Then, in this order:
//
//   prepareStart        brings the stored values in order, before anything reads them
//   addFeatureStyles    after the styles of the menu
//   beginPage           switches the loop on and takes note of the page
//   scheduleFirstTick   starts the loop
//
// Used by: start.ts, which builds the menu in between
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { importLegacyLog } from "../core/log/logStore";
import { kickAutoLoop } from "../core/scheduler/autoLoopKick";
import { autoLoopEnabled, readStoredIntervalMs } from "../core/scheduler/autoLoopSwitch";
import { bindMouseEvents, mousePauseEnabled } from "../core/scheduler/mousePause";
import { setDefaults } from "../core/state/defaults";
import { migrateKeyPrefix } from "../core/storage/keyPrefix";
import { deleteRetiredValue } from "../core/storage/unregisteredKeys";
import { restoreTimers } from "../core/timers/timers";
import { ads } from "../features/ads/feature";
import { club } from "../features/club/feature";
import { contest } from "../features/contest/feature";
import { dailyGoals } from "../features/dailyGoals/feature";
import { heroStats } from "../features/heroStats/feature";
import { league } from "../features/league/feature";
import { market } from "../features/market/feature";
import { missions } from "../features/missions/feature";
import { placeOfPower } from "../features/placeOfPower/feature";
import { hideOffers } from "../game/ads";
import { ConfigHelper } from "../game/ConfigHelper";
import { getPage } from "../game/PageHelper";
import { watchHistoryRestore } from "../game/pageHistory";
import { noteArrival, readLastPageCalled } from "../game/PageNavigationService";
import { afterPageDrawn } from "../mechanics/afterPageDrawn";
import { checkNavigationAnswer } from "../mechanics/eventCleanup";
import { listenToGameAnswers } from "../mechanics/gameAnswers";
import { readRunOnGirlPage } from "../mechanics/girlAwakening";
import { toolMode } from "../mechanics/haremToolRun";
import { reportToNutakuFrame } from "../mechanics/nutakuFrame";
import { rememberWorld } from "../mechanics/trolls";
import { haltScript } from "./boot";
import { isBurstActive } from "./burst";
import { resetAfterUpdate } from "./scriptUpdate";
import { migrateOldSettings } from "./settingsMigration";

const FIRST_TICK_MS = 1000;
// After a long pause (hibernation, a tab in the background) the first request
// can meet a server that limits the rate, so the page gets more time (#1598).
const LONG_PAUSE_MS = 60_000;
const FIRST_TICK_AFTER_PAUSE_MS = 4000;

/** Without the prefix; nothing reads them. */
const RETIRED_KEYS = [
    "Temp_freshStart", "Temp_teamInfoCollapsed", "Setting_autoFreeBundlesCollectablesList",
];

/** The order matters: see scriptUpdate.ts and settingsMigration.ts. */
export function prepareStart(deleteTempValues: () => void): void {
    resetAfterUpdate(deleteTempValues);
    club.onStart();
    migrateKeyPrefix();
    // A log written by 8.10.46 or older lives in the same tab as the reload
    // that brings this version in (#1841).
    importLegacyLog();
    rememberWorld();
    // A one-time cleanup: remove this line once the release has gone out.
    RETIRED_KEYS.forEach(deleteRetiredValue);
    league.onStart();
    hideOffers();
    restoreTimers();
    migrateOldSettings();
    setDefaults();
    if (mousePauseEnabled.read()) bindMouseEvents();
}

export function addFeatureStyles(): void {
    const activities = ["pagesIDMissions", "pagesIDContests", "pagesIDPowerplacemain", "pagesIDDailyGoals"];
    if (activities.some((id) => getPage() === ConfigHelper.getHHScriptVars(id))) {
        contest.addStyles();
        placeOfPower.addStyles();
        dailyGoals.addStyles();
        afterPageDrawn(dailyGoals.addMarks);
        missions.addStyles();
    }
    ads.addStyles();
}

/** False on a page without the game; the script is switched off then. */
export function beginPage(): boolean {
    // Before the features act below: their requests are answered to it as well.
    listenToGameAnswers();
    // A run of the harem tools goes over several pages and must not be
    // interrupted: the loop stays off until the run ends. So does the run that
    // awakens girls, on the pages of these girls.
    if (!toolMode.read() && !readRunOnGirlPage()) autoLoopEnabled.write(true);
    if (isNaN(readStoredIntervalMs())) setDefaults(true);

    if (isBurstActive()) {
        market.onActiveStart();
        heroStats.onActiveStart();
    }
    reportToNutakuFrame();
    noteArrival();
    // getPage() only reads, so halting is up to the caller.
    if (getPage(true) === "") {
        haltScript("game root element missing on startup");
        return false;
    }
    checkNavigationAnswer();
    watchHistoryRestore();
    return true;
}

export function scheduleFirstTick(): void {
    const lastPageAtMs = readLastPageCalled().dateTime;
    const isAfterPause = lastPageAtMs > 0 && nowMs() - lastPageAtMs > LONG_PAUSE_MS;
    if (isAfterPause) {
        logHHAuto(`Cold start detected (last activity > ${LONG_PAUSE_MS / 1000}s ago), delaying first autoLoop by ${FIRST_TICK_AFTER_PAUSE_MS}ms`);
    }
    kickAutoLoop(isAfterPause ? FIRST_TICK_AFTER_PAUSE_MS : FIRST_TICK_MS);
}
