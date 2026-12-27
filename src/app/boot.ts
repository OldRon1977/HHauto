// boot.ts -- from the load of the script to the page being ready for it.
//
//   1. offers the debug log in the menu of the script manager, on every page
//   2. counts the game's requests (game/ajaxTracker.ts), as early as possible:
//      whoever leaves the page later waits for the requests in flight (#1598)
//   3. a page without jQuery is not the game. "Forbidden" is reloaded, later
//      each time (core/scheduler/forbiddenBackoff.ts)
//   4. waits for the hero data. When it does not come, the page is reloaded,
//      a few times at most (core/scheduler/heroBootRecovery.ts)
//   5. hands over to onHeroLoaded, unless nobody is logged in
//
// Used by: StartService, which hands in what is in no layer yet
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { autoLoopEnabled, masterEnabled } from "../core/scheduler/autoLoopSwitch";
import { recordForbidden, recordForbiddenPage } from "../core/scheduler/forbiddenBackoff";
import { countHeroGiveupReload, forgetHeroGiveupReloads, HERO_GIVEUP_MAX_RELOADS } from "../core/scheduler/heroBootRecovery";
import { installAjaxTracker, setOnAjaxForbidden } from "../game/ajaxTracker";
import { readLoadedHero } from "../game/HeroHelper";
import { readJQuery } from "../game/pageData";
import { isForbiddenPage, isLoginMissing, isWrapperFrame, readPagePath } from "../game/pageLoad";
import { safeReload } from "../game/PageNavigationService";
import { getTextForUI } from "../ui/i18n/getTextForUI";

const HERO_MAX_RETRIES = 15;
const HERO_RETRY_MS = 5000;

export interface BootPorts {
    saveDebugLog: () => void;
    /** Sets the script up on a page of the game with a logged-in player. */
    onHeroLoaded: () => void;
}

/** How often the hero was missing on this page, and since when. */
interface HeroWait {
    misses: number;
    sinceMs: number;
}

/** Called once per page load. */
export function bootScript(ports: BootPorts): void {
    boot(ports, { misses: 0, sinceMs: 0 });
}

function boot(ports: BootPorts, wait: HeroWait): void {
    // The handle GM_registerMenuCommand returns is only good for
    // GM_unregisterMenuCommand, and nothing here unregisters it.
    GM_registerMenuCommand(getTextForUI("saveDebug", "elementText"), ports.saveDebugLog);
    trackRequests();

    if (readJQuery() == undefined) {
        console.log("HHAUTO WARNING: No jQuery found.");
        if (isForbiddenPage()) reloadForbiddenPage();
        return;
    }
    // Issue #1735: in the frame around the game the hero never comes, and
    // waiting for it there looked like a freeze.
    if (isWrapperFrame()) {
        logHHAuto("Not a game page (/), skipping init in this frame.");
        return;
    }
    if (readLoadedHero() === undefined) {
        waitForHero(ports, wait);
        return;
    }
    // Said on every load: a log with only the failures cannot show that the
    // hero was found (#1735).
    logHHAuto(wait.misses > 0
        ? `Hero object available after ${wait.misses} retries (elapsed=${nowMs() - wait.sinceMs}ms, page=${readPagePath()}).`
        : `Hero object available (page=${readPagePath()}).`);
    forgetHeroGiveupReloads();
    if (isLoginMissing()) {
        logHHAuto("Not logged in, please login first!");
        return;
    }
    ports.onHeroLoaded();
}

function trackRequests(): void {
    try {
        installAjaxTracker();
        // Handed in, so that the tracker does not know the storage.
        setOnAjaxForbidden(() => { try { recordForbidden(); } catch { /* the request goes on */ } });
    } catch { /* tracker is best-effort */ }
}

function reloadForbiddenPage(): void {
    const { count, delaySeconds } = recordForbiddenPage();
    logHHAuto(`HHAUTO WARNING: "Forbidden" detected (#${count}), reloading the page in ${delaySeconds} seconds`);
    safeReload(delaySeconds * 1000);
}

/** Looks again later, or gives up on this page load. */
function waitForHero(ports: BootPorts, wait: HeroWait): void {
    const misses = wait.misses + 1;
    const sinceMs = wait.misses === 0 ? nowMs() : wait.sinceMs;
    // The page and the time tell a slow page of the game apart from one where
    // the hero never comes (#1735).
    const where = `page=${readPagePath()}, elapsed=${nowMs() - sinceMs}ms`;
    if (misses <= HERO_MAX_RETRIES) {
        logHHAuto(`???no Hero??? (attempt ${misses}/${HERO_MAX_RETRIES}, ${where})`);
        setTimeout(() => boot(ports, { misses, sinceMs }), HERO_RETRY_MS);
        return;
    }
    const reload = countHeroGiveupReload();
    if (reload === null) {
        logHHAuto(`Hero object not available after ${HERO_MAX_RETRIES} retries and ${HERO_GIVEUP_MAX_RELOADS} auto-reloads. Giving up. Try reloading the page. (${where})`);
        return;
    }
    logHHAuto(`Hero object not available after ${HERO_MAX_RETRIES} retries. Auto-reloading (attempt ${reload}/${HERO_GIVEUP_MAX_RELOADS}, ${where}).`);
    safeReload();
}

/**
 * Switches the script and its loop off. getPage() does not do this itself: it
 * only reads, and a caller that meets a page still being drawn would switch
 * everything off without knowing.
 */
export function haltScript(reason: string): void {
    logHHAuto(`haltScript: ${reason}`);
    masterEnabled.write(false);
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");
}
