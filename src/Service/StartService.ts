// StartService.ts
//
// One-time initialization that runs when the script first loads on a
// game page. Responsibilities:
//
//   - Version migration: detects script version changes and runs
//     data migrations (e.g. consolidating mask reward settings)
//   - Environment checks: verifies jQuery is loaded, Hero object
//     exists, and the user is logged in before proceeding
//   - Menu setup: creates the HHAuto settings menu, populates
//     dynamic dropdowns (troll targets, league sort, labyrinth),
//     and binds all event handlers
//   - UI injection: adds the pInfo overlay, hides cross-game promo
//     banners, moves ads, and sets up the debug dialog
//   - Auto-loop start: restores timers from storage, applies
//     defaults, then kicks off the first autoLoop() call
//
// The hardened_start() function is the entry point, called once by
// src/index.ts. It installs the AJAX tracker, answers a "Forbidden" page
// (no jQuery) with a backed-off reload, and otherwise runs start(), which
// waits for the game's hero data with a bounded retry and reload.
//
// Used by: src/index.ts (entry point)
import { nowMs } from "../core/clock";
import { lastRunVersion } from "../core/lastRunVersion";
import { autoLoop, connectAutoLoop } from "../app/autoLoop";
import { isBurstActive } from "../app/burst";
import { hideClaimedEnabled } from "../app/pageSettings";
import { ConfigHelper } from "../game/ConfigHelper";
import { safeReload } from "../game/PageNavigationService";
import { ads } from "../features/ads/feature";
import { heroStats } from "../features/heroStats/feature";
import { getHHVars } from "../game/gameVars";
import { readLoadedHero } from "../game/HeroHelper";
import { readJQuery, readNutakuData } from "../game/pageData";
import { addEventsOnMenuItems, applyMenuLayout, getMenu, getMenuValues, HHMenu, initMenuTabs, maskInactiveMenus, setMenuValues, switchHHMenuButton } from "../Helper/HHMenuHelper";
import { applyMenuDensity, bindMenuStateUpdates, refreshMenuState } from "../Helper/menu/MenuTabs";
import { manageTranslationPopUp } from "../Helper/LanguageHelper";
import { getTextForUI } from "../ui/i18n/getTextForUI";
import { getPage } from "../game/PageHelper";
import { watchHistoryRestore } from "../game/pageHistory";
import { debugDeleteAllVars, debugDeleteTempVars, migrateHHVars, saveHHStoredVarsDefaults, saveHHVarsSettingsAsJSON, setHHStoredVarToDefault } from "../Helper/StorageHelper";
import { deleteStoredValue, getStorageItem, getStoredJSON, getStoredValue, setStoredValue } from "../core/storage/storage";
import { getTimeLeft } from "../mechanics/timeLeft";
import { restoreTimers, setTimer, Timers } from "../core/timers/timers";
import { club } from "../features/club/feature";
import { contest } from "../features/contest/feature";
import { dailyGoals } from "../features/dailyGoals/feature";
import { checkNavigationAnswer } from "../mechanics/eventCleanup";
import { listenToGameAnswers } from "../mechanics/gameAnswers";
import { toolMode } from "../mechanics/haremToolRun";
import { league } from "../features/league/feature";
import { buyListValidationMessage, migrateBuyList, migrateSavedDefaults } from "../features/market/buyList";
import { market } from "../features/market/feature";
import { missions } from "../features/missions/feature";
import { monthlyCard } from "../features/monthlyCard/feature";
import { placeOfPower } from "../features/placeOfPower/feature";
import { findLastTroll, getMainTrollOfWorld, isMainAdventure, mainWorld } from "../mechanics/trolls";
import { fillHHPopUp, maskHHPopUp } from "../ui/HHPopup";
import { importLegacyLog } from "../core/log/logStore";
import { logHHAuto } from "../core/log/log";
import { saveHHDebugLog } from "../Utils/DebugLogExport";
import { myfileLoad_onChange, replaceCheatClick } from "../Utils/Utils";
import { HHStoredVarPrefixKey, HHStoredVars } from "../config/HHStoredVars";
import { HHAuto_inputPattern } from "../config/InputPattern";
import { SK, TK } from "../config/StorageKeys";
import { createPInfo, updateData } from "./InfoService";
import { FeaturePopupService } from "./FeaturePopupService";
import { SurveyService } from "./SurveyService";
import { PipelineOrderService } from "./PipelineOrderService";
import { MenuOrderService } from "./MenuOrderService";
import { bindMouseEvents, mousePauseEnabled } from "../core/scheduler/mousePause";
import { disableToolTipsDisplay, enableToolTipsDisplay, manageToolTipsDisplay } from "./TooltipService";
import { installAjaxTracker, setOnAjaxForbidden } from '../game/ajaxTracker';
import {
    nextForbiddenDelaySeconds,
    nextStreakCount,
    recordForbidden,
    FORBIDDEN_COUNT_KEY,
    FORBIDDEN_LAST_AT_KEY,
} from '../core/scheduler/forbiddenBackoff';
import {
    HERO_GIVEUP_MAX_RELOADS,
    nextHeroGiveupReloadCount,
    sanitizeHeroGiveupReloadCount,
    shouldReloadAfterHeroGiveup,
} from '../core/scheduler/heroBootRecovery';
import { migratedLabyPath } from "../features/labyrinth/plannedPath";

var started=false;
var heroRetryTimer: ReturnType<typeof setTimeout> | null = null;
var heroRetryCount = 0;
var heroRetryFirstAt = 0;
const HERO_MAX_RETRIES = 15;

// sessionStorage key for the Hero-giveup auto-reload counter (issue #1788).
// Built at call time (never at module top level) to avoid the HHStoredVars
// TDZ/import-cycle hazard and the top-level-storage-key CI gate.
function heroGiveupReloadKey(): string {
    return HHStoredVarPrefixKey + 'Temp_heroGiveupReloads';
}

// Persistent Forbidden backoff (issue #1598).
//
// The reload-delay formula lives in forbiddenBackoff.ts so it can be
// unit-tested in isolation. The counter itself lives in sessionStorage
// so it survives location.reload() but resets when the user closes the
// tab. On a successful start() (Hero object available), the counter is
// cleared, so a single transient Forbidden does not penalise later runs.

// Menu fields that need a check the HTML pattern cannot express. The value is
// the message that turns the input red; "" means fine.
const EXTRA_FIELD_VALIDATORS: Record<string, (value: string) => string> = {
    autoBuyBoostersFilter: buyListValidationMessage,
};

// Cold-start delay (issue #1598).
//
// After a long inactivity (PC hibernation, tab in background, slow page
// load) the very first AJAX call from this script tab can hit a
// rate-limited server window. We delay the initial autoLoop tick by a
// few seconds when the last recorded activity is older than the
// threshold below, giving the page time to settle before any module
// fires a navigation.
const COLD_START_THRESHOLD_MS = 60 * 1000;
const COLD_START_DELAY_MS = 4000;
const NORMAL_START_DELAY_MS = 1000;

class StartService {
    static checkVersion()
    {
        // By key: on a first start nothing is stored yet, and the log line
        // says "undefined" instead of the default.
        const previousScriptVersion = getStoredValue(lastRunVersion.key);
        if (previousScriptVersion != GM.info.script.version) {
            logHHAuto(`New script version detected from ${previousScriptVersion} to ${GM.info.script.version}`);
            lastRunVersion.write(GM.info.script.version);

            // +Raid Stars migration handled below (outside version check)

            if ('7.26.0' === GM.info.script.version) {
                // sett all mask rewards to true if any of the previous individual mask rewards where true
                let maskReward = false;
                if (getStoredValue(HHStoredVarPrefixKey + SK.PoAMaskRewards) === "true") maskReward = true;
                if (getStoredValue(HHStoredVarPrefixKey + SK.PoVMaskRewards) === "true") maskReward = true;
                if (getStoredValue(HHStoredVarPrefixKey + SK.PoGMaskRewards) === "true") maskReward = true;
                if (getStoredValue(HHStoredVarPrefixKey + SK.SeasonMaskRewards) === "true") maskReward = true;
                if (getStoredValue(HHStoredVarPrefixKey + SK.SeasonalEventMaskRewards) === "true") maskReward = true;
                hideClaimedEnabled.write(maskReward);

                // delete old individual mask rewards settings
                deleteStoredValue(HHStoredVarPrefixKey + SK.PoAMaskRewards);
                deleteStoredValue(HHStoredVarPrefixKey + SK.PoVMaskRewards);
                deleteStoredValue(HHStoredVarPrefixKey + SK.PoGMaskRewards);
                deleteStoredValue(HHStoredVarPrefixKey + SK.SeasonMaskRewards);
                deleteStoredValue(HHStoredVarPrefixKey + SK.SeasonalEventMaskRewards);
            }

            // Issue #1784: clear the temporary working data once whenever a
            // new script version is installed. Some updates leave stale
            // timing/rotation state behind that glitches the loop; wiping the
            // Temp vars forces the script to rebuild them from scratch on the
            // fresh version. This is the same operation as the manual "Delete
            // Temp Storage" button (debugDeleteTempVars), which preserves all
            // Settings and only resets Temp vars.
            //
            // Runs AFTER the per-version migrations above so it cannot clobber
            // a migration mid-flight. lastRunVersion is itself a Temp var, so
            // the wipe resets it to its "0" default; we MUST re-write it after
            // the wipe, otherwise the next page load would see "0" != current
            // version, detect a "new version" again and re-wipe on every load
            // (exactly the update loop this feature is meant to prevent).
            debugDeleteTempVars();
            lastRunVersion.write(GM.info.script.version);
        }
    }
}

/** Asks for an issue when the script runs on a host that is no known game. */
export function showUnknownGamePopup(hostname: string)
{
    const gameID = $('body[page][id]').attr('id');
    fillHHPopUp("unknownURL","Game URL unknown",'<p>This HH URL is unknown to the script.<br>To add it please open an issue in <a href="https://github.com/OldRon1977/HHauto/issues" target="_blank">Github</a> with following informations : <br>Hostname : '+hostname+'<br>gameID : '+gameID+'<br>You can also use this direct link : <a  target="_blank" href="https://github.com/OldRon1977/HHauto/issues/new?template=enhancement_request.md&title=Support%20for%20'+hostname+'&body=Please%20add%20new%20URL%20with%20these%20infos%20%3A%20%0A-%20hostname%20%3A%20'+hostname+'%0A-%20gameID%20%3A%20'+gameID+'%0AThanks">Github issue</a></p>');
}

export function setDefaults(force = false)
{
    for (const i of Object.keys(HHStoredVars))
    {
        if ((HHStoredVars as any)[i].storage !== undefined )
        {
            const storageItem = getStorageItem((HHStoredVars as any)[i].storage);
            let isInvalid = false;
            if ((HHStoredVars as any)[i].isValid !== undefined && storageItem[i] !== undefined)
            {
                isInvalid = !(HHStoredVars as any)[i].isValid.test(storageItem[i]);
                if (isInvalid)
                {
                    logHHAuto("HHStoredVar "+i+" is invalid, reseting.");
                    logHHAuto("HHStoredVar "+i+" current value : "+storageItem[i]);
                }
            }
            if ((HHStoredVars as any)[i].default !== undefined )
            {
                if (storageItem[i] === undefined || force || isInvalid)
                {
                    setHHStoredVarToDefault(i);
                }
            }
            else
            {
                if (force ||isInvalid)
                {
                    storageItem.removeItem(i);
                }
            }
        }
        else
        {
            logHHAuto("HHStoredVar "+i+" has no storage defined.");
        }
    }
}


/** What the loop shows in the info panel and on the menu button, and how it resets broken settings. */
export function connectLoopToMenu(): void
{
    connectAutoLoop({
        refreshPanel: updateData,
        showActivity: switchHHMenuButton,
        resetToDefaults: () => setDefaults(true),
    });
}

export function hardened_start()
{
    // The handle GM_registerMenuCommand returns is only good for
    // GM_unregisterMenuCommand, and nothing here unregisters it.
    GM_registerMenuCommand(getTextForUI("saveDebug","elementText"), saveHHDebugLog);
    // Install the AJAX request counter as early as possible so any later
    // page-changing module call can wait for in-flight game POSTs to
    // finish (prevents NS_BINDING_ABORTED -> Forbidden race, issue #1598).
    try {
        installAjaxTracker();
        // Wire AjaxTracker's 403 hook to the persistent backoff counter.
        // Done here (not via a direct import inside AjaxTracker) to keep
        // AjaxTracker free of any HHStoredVars dependency: several modules import
        // AjaxTracker, and a storage import there would pull it into their
        // import cycles (issue #1598 follow-up).
        setOnAjaxForbidden(() => { try { recordForbidden(); } catch {} });
    } catch { /* tracker is best-effort */ }

    if (readJQuery() == undefined) {
        console.log("HHAUTO WARNING: No jQuery found.");

        try {
            const forbiddenWords = document.getElementsByTagName('body')[0].innerText === 'Forbidden';
            if (forbiddenWords) {
                // Persistent backoff: each consecutive Forbidden doubles
                // the window. The counter only resets when no Forbidden
                // has been seen for FORBIDDEN_STREAK_WINDOW_MS, so
                // brief recoveries (e.g. one PoP claim succeeding
                // between two Forbiddens) do not reset the streak.
                let prevCount = 0;
                let prevAt = 0;
                try {
                    const rawCount = sessionStorage.getItem(FORBIDDEN_COUNT_KEY);
                    prevCount = rawCount ? parseInt(rawCount, 10) : 0;
                    if (!Number.isFinite(prevCount) || prevCount < 0) prevCount = 0;
                    const rawAt = localStorage.getItem(FORBIDDEN_LAST_AT_KEY);
                    prevAt = rawAt ? parseInt(rawAt, 10) : 0;
                    if (!Number.isFinite(prevAt) || prevAt < 0) prevAt = 0;
                } catch { /* sessionStorage unavailable */ }

                const now = nowMs();
                const count = nextStreakCount(prevCount, prevAt, now);
                try {
                    sessionStorage.setItem(FORBIDDEN_COUNT_KEY, String(count));
                    localStorage.setItem(FORBIDDEN_LAST_AT_KEY, String(now));
                } catch {}

                const time = nextForbiddenDelaySeconds(count);
                logHHAuto('HHAUTO WARNING: "Forbidden" detected (#' + count + '), reloading the page in ' + time + ' seconds');
                // C1: safeReload combines setTimeout + waitForAjaxIdle + location.reload
                // and honors the navigation mutex, so concurrent forbidden
                // pages cannot fire two reloads back-to-back.
                safeReload(time * 1000);
            }
        } catch {}
        return;
    }
    if (!started)
    {
        started=true;
        // Before start(): a page without hero data kicks the loop while start() still waits.
        connectLoopToMenu();
        start();
    }

}

/**
 * Halts the script by clearing master and autoLoop in storage.
 *
 * The kill switch is explicit and separate from getPage(): a read that also
 * hard-stops the script lets any caller hitting a transient DOM state disable
 * everything without realising it, so callers opt into halting explicitly.
 */
export function haltScript(reason: string): void
{
    logHHAuto(`haltScript: ${reason}`);
    setStoredValue(HHStoredVarPrefixKey + SK.master, "false");
    setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
    logHHAuto("setting autoloop to false");
}

function start() {

    // Issue #1735: the userscript also runs in the non-game wrapper frame
    // whose pathname is "/". The game is always served under a real path
    // (/home.html, /quest/..., side-quests.html, ...), never bare "/". In that
    // wrapper frame shared.Hero never appears, so the retry loop below spammed
    // "no Hero" and gave up after ~75s, looking like a freeze. Skip init there;
    // the actual game frame (e.g. /home.html) is unaffected and runs normally.
    if (location.pathname === '/') {
        logHHAuto('Not a game page (/), skipping init in this frame.');
        return;
    }

    if (readLoadedHero() === undefined)
    {
        if (heroRetryCount === 0) heroRetryFirstAt = nowMs();
        heroRetryCount++;
        // Diagnostics (issue #1735): record which page the init is stuck on and
        // how long shared.Hero has been missing, so real logs can tell a
        // slow-loading game page apart from a non-game page where Hero never
        // comes -- without needing console access (the game globals are not
        // visible in the DevTools console context).
        const elapsed = nowMs() - heroRetryFirstAt;
        if (heroRetryCount > HERO_MAX_RETRIES) {
            // Issue #1788: the page loaded but never populated the game data
            // object (window.shared.Hero). Instead of freezing until the user
            // reloads by hand, try a bounded number of automatic reloads. The
            // counter lives in sessionStorage (survives reload, resets on tab
            // close) and is cleared once a boot succeeds, so an isolated slow
            // load does not eat into a later, unrelated load's reload budget.
            // A page that never loads its script at all cannot be recovered
            // this way -- there is no HHAuto code running on it.
            let prevReloads = 0;
            try {
                prevReloads = sanitizeHeroGiveupReloadCount(sessionStorage.getItem(heroGiveupReloadKey()));
            } catch { /* sessionStorage unavailable */ }
            if (shouldReloadAfterHeroGiveup(prevReloads)) {
                const nextReloads = nextHeroGiveupReloadCount(prevReloads);
                try { sessionStorage.setItem(heroGiveupReloadKey(), String(nextReloads)); } catch { /* sessionStorage unavailable */ }
                logHHAuto('Hero object not available after ' + HERO_MAX_RETRIES + ' retries. Auto-reloading (attempt ' + nextReloads + '/' + HERO_GIVEUP_MAX_RELOADS + ', page=' + location.pathname + ', elapsed=' + elapsed + 'ms).');
                safeReload();
            } else {
                logHHAuto('Hero object not available after ' + HERO_MAX_RETRIES + ' retries and ' + HERO_GIVEUP_MAX_RELOADS + ' auto-reloads. Giving up. Try reloading the page. (page=' + location.pathname + ', elapsed=' + elapsed + 'ms)');
            }
            return;
        }
        logHHAuto('???no Hero??? (attempt ' + heroRetryCount + '/' + HERO_MAX_RETRIES + ', page=' + location.pathname + ', elapsed=' + elapsed + 'ms)');
        started = false;
        heroRetryTimer = setTimeout(hardened_start, 5000);
        return;
    }
    // Hero available, cancel any pending retry and reset counter
    if (heroRetryTimer !== null) {
        clearTimeout(heroRetryTimer);
        heroRetryTimer = null;
    }
    // Positive confirmation (issue #1735): the log only ever recorded the
    // "no Hero" failures, so a successful load was silent. Emit a one-per-load
    // line so it is verifiable that shared.Hero was actually found, including
    // how long it took when there were retries.
    if (heroRetryCount > 0) {
        logHHAuto('Hero object available after ' + heroRetryCount + ' retries (elapsed=' + (nowMs() - heroRetryFirstAt) + 'ms, page=' + location.pathname + ').');
    } else {
        logHHAuto('Hero object available (page=' + location.pathname + ').');
    }
    heroRetryCount = 0;
    heroRetryFirstAt = 0;
    // Boot succeeded: reset the auto-reload budget so a later, unrelated slow
    // load starts fresh (issue #1788).
    try { sessionStorage.removeItem(heroGiveupReloadKey()); } catch { /* sessionStorage unavailable */ }
    if($("a[rel='phoenix_member_login']").length > 0)
    {    
        logHHAuto('Not logged in, please login first!');
        return;
    }

    StartService.checkVersion();
    club.onStart();
    Object.assign(HHAuto_inputPattern, monthlyCard.readInputPatterns());
    replaceCheatClick();
    migrateHHVars();
    // A log written by 8.10.46 or older lives in the same tab as the reload
    // that brings this version in -- carry it into the ring instead of
    // dropping the session the user was collecting (#1841 log volume).
    importLegacyLog();
    
    const id_world = getHHVars('Hero.infos.questing.id_world');
    if (isMainAdventure()) mainWorld.write(id_world);
    else setStoredValue(HHStoredVarPrefixKey + TK.SideAdventureWorldID, id_world);
    // The key before Temp_MainWorld. On Pornstar, Gay and Trans Pornstar Harem it may hold
    // a side world (issue #1964), so it is dropped, not carried over. A
    // one-time cleanup: remove this line once the release has gone out.
    localStorage.removeItem(HHStoredVarPrefixKey + 'Temp_MainAdventureWorldID');

    league.onStart();

    $('.redirect.gay').hide();
    $('.redirect.comix').hide();

    $('#starter_offer').hide();
    $('#starter_offer_background').hide();

    restoreTimers();

    // Migrate +Raid Stars stored value to string-based selection (runs every load).
    // Handles: old boolean ("true"/"false"), old selectedIndex ("1"/"2"/"4"),
    // old grade-based ("0"/"3"/"5"/"6"), current string ("off"/"exact3"/"min3"/"exact5").
    const raidStarsVal = getStoredValue(HHStoredVarPrefixKey + SK.plusLoveRaidMythic);
    if (raidStarsVal !== undefined && raidStarsVal !== null) {
        const selectionMap: Record<string, string> = {
            "true": "exact5", "false": "off",                           // old boolean format
            "1": "exact3", "2": "exact5", "4": "exact5",                 // old selectedIndex format
            "0": "off", "3": "exact3", "5": "exact5", "6": "exact5"      // old grade-based format
            // "off","exact3","min3","exact5" are already valid
        };
        if (selectionMap[raidStarsVal] !== undefined) {
            setStoredValue(HHStoredVarPrefixKey + SK.plusLoveRaidMythic, selectionMap[raidStarsVal]);
            logHHAuto("Migrated +Raid Stars value '" + raidStarsVal + "' → '" + selectionMap[raidStarsVal] + "'");
        }
    }

    // Migrate Season focus stored value to string-based selection (runs every load).
    // Handles the old boolean "Ignore if no event girls" switch: "true" kept
    // fighting for girls AND skins, so it maps to "girlAndSkin".
    const seasonFocusVal = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonFocus);
    if (seasonFocusVal !== undefined && seasonFocusVal !== null) {
        const focusMap: Record<string, string> = {
            "true": "girlAndSkin", "false": "off"
            // "off","girl","girlAndSkin" are already valid
        };
        if (focusMap[seasonFocusVal] !== undefined) {
            setStoredValue(HHStoredVarPrefixKey + SK.autoSeasonFocus, focusMap[seasonFocusVal]);
            logHHAuto("Migrated Season focus value '" + seasonFocusVal + "' → '" + focusMap[seasonFocusVal] + "'");
        }
    }

    // Migrate the booster buy settings to one field (#1844). "Filter" said
    // which boosters, "Max Booster" how many of each; they are now one list of
    // "code:amount" pairs, so the two halves of one decision cannot contradict
    // each other. The conversion is per entry, so an entry that already carries
    // an amount is left alone and the migration can meet its own output without
    // damaging it.
    //
    // The user's own saved defaults have to be converted with it. They are
    // consulted by setHHStoredVarToDefault whenever a key is missing, so
    // leaving them in the old shape had two effects, both seen in a live log:
    // deleting the Max Booster key was undone by setDefaults() on the very next
    // line and the migration ran again on every load, and a reset to defaults
    // would have restored the old "MB1" shape into a field that now paints such
    // a value red and stops buying.
    const legacyMaxBooster = getStoredValue(HHStoredVarPrefixKey + SK.maxBooster);
    const userDefaults = getStoredJSON<Record<string, string> | null>(HHStoredVarPrefixKey + SK.saveDefaults, null);
    const savedMaxBooster = userDefaults?.[HHStoredVarPrefixKey + SK.maxBooster];
    if ((legacyMaxBooster !== undefined && legacyMaxBooster !== null) || savedMaxBooster !== undefined) {
        const currentList = getStoredValue(HHStoredVarPrefixKey + SK.autoBuyBoostersFilter);
        const migrated = migrateBuyList(currentList, legacyMaxBooster ?? savedMaxBooster);
        if (migrated !== currentList) {
            setStoredValue(HHStoredVarPrefixKey + SK.autoBuyBoostersFilter, migrated);
            logHHAuto("Migrated boosters to buy: '" + currentList + "' + max " + (legacyMaxBooster ?? savedMaxBooster) + " -> '" + migrated + "'");
        }
        const updatedDefaults = migrateSavedDefaults(
            userDefaults,
            HHStoredVarPrefixKey + SK.autoBuyBoostersFilter,
            HHStoredVarPrefixKey + SK.maxBooster,
        );
        if (updatedDefaults !== null) {
            setStoredValue(HHStoredVarPrefixKey + SK.saveDefaults, JSON.stringify(updatedDefaults));
            logHHAuto("Migrated boosters to buy in the saved defaults too.");
        }
        deleteStoredValue(HHStoredVarPrefixKey + SK.maxBooster);
    }

    // Retire the Labyrinth "Hard mode" switch (#1581): on, with no path
    // chosen, becomes the "Most red" path. The key is deleted either way, so
    // this runs once per user.
    const labyHardMode = getStoredValue(HHStoredVarPrefixKey + SK.autoLabyHard);
    if (labyHardMode !== undefined && labyHardMode !== null) {
        const labyPath = migratedLabyPath(labyHardMode, getStoredValue(HHStoredVarPrefixKey + SK.autoLabyPath));
        if (labyPath !== null) {
            setStoredValue(HHStoredVarPrefixKey + SK.autoLabyPath, labyPath);
            logHHAuto("Migrated Labyrinth Hard mode -> path '" + labyPath + "'");
        }
        deleteStoredValue(HHStoredVarPrefixKey + SK.autoLabyHard);
    }

    setDefaults();

    if (mousePauseEnabled.read()) {
        bindMouseEvents();
    }

    const hhAutoMenu = new HHMenu();
    $('#contains_all').prepend(getMenu());

    hhAutoMenu.createMenuButton();
    addEventsOnMenuItems();

    $("#showTooltips").on("change",() => {
        if ((<HTMLInputElement>$("#showTooltips")[0]).checked)
        {
            enableToolTipsDisplay(true);
        }
        else
        {
            disableToolTipsDisplay(true);
        }
    });

    const pInfoDiv = createPInfo();

    if(
        getPage()==ConfigHelper.getHHScriptVars("pagesIDMissions")
    || getPage()==ConfigHelper.getHHScriptVars("pagesIDContests")
    || getPage()==ConfigHelper.getHHScriptVars("pagesIDPowerplacemain")
    || getPage()==ConfigHelper.getHHScriptVars("pagesIDDailyGoals")
    )
    {
        contest.addStyles();
        placeOfPower.addStyles();
        dailyGoals.addStyles();
        setTimeout(dailyGoals.addMarks, 500);
        missions.addStyles();
    }

    ads.addStyles();

    listenToGameAnswers();

    $('#contains_all').append(pInfoDiv);
    maskInactiveMenus();
    // After masking: an area whose groups are all hidden on this game loses its
    // tab button, so this has to know what maskInactiveMenus() just hid.
    initMenuTabs();

    // Add auto troll options
    let lastTrollIdAvailable:number = -1;
    if (isMainAdventure()) {
        lastTrollIdAvailable = findLastTroll();
    } else {
        // The main trolls follow the main world; the side trolls get their own
        // section of the menu. Without a stored main world every main troll is
        // listed: the game is only being asked which are open, and a menu
        // without the saved choice would lose it. A troll that is not open is
        // not fought (isTrollAvailable).
        const world = mainWorld.read();
        lastTrollIdAvailable = world > 0
            ? getMainTrollOfWorld(world)
            : ConfigHelper.getHHScriptVars("trollzList").length - 1;
    }
    hhAutoMenu.fillTrollSelectMenu(lastTrollIdAvailable);
    hhAutoMenu.fillLoveRaidSelectMenu();
    hhAutoMenu.fillRaidStarsMenu();
    hhAutoMenu.fillSeasonFocusMenu();

    // Add league options
    hhAutoMenu.fillLeagueSelectMenu();
    hhAutoMenu.fillLeaguSortMenu();
    hhAutoMenu.fillLabyDifficultyMenu();
    hhAutoMenu.fillLabyPathMenu();

    setMenuValues();
    getMenuValues();
    // Only now do the checkboxes carry their stored state, so this is the
    // earliest point at which the block marks and rail badges can be real.
    refreshMenuState();
    bindMenuStateUpdates();
    applyMenuDensity(getStoredValue(HHStoredVarPrefixKey + SK.menuCompact) === "true");
    manageToolTipsDisplay();

    $("#git").on("click", function(){ window.open("https://github.com/OldRon1977/HHauto/wiki"); });
    $("#ReportBugs").on("click", function(){ window.open("https://github.com/OldRon1977/HHauto/issues?q=is%3Aissue+is%3Aopen+sort%3Aupdated-desc"); });
    $("#loadConfig").on("click", function(){
        const LoadDialog='<p>After you select the file the settings will be automatically updated.</p><p> If nothing happened, then the selected file contains errors.</p><p id="LoadConfError"style="color:#f53939;"></p><p><label><input type="file" id="myfile" accept=".json" name="myfile"> </label></p>';
        fillHHPopUp("loadConfig",getTextForUI("loadConfig","elementText"), LoadDialog);
        $('#myfile').on('change', myfileLoad_onChange);

    });
    $("#saveConfig").on("click", saveHHVarsSettingsAsJSON);
    $("#saveDefaults").on("click", saveHHStoredVarsDefaults);
    $("#DebugMenu").on("click", function(){
        const debugDialog =   '<div style="padding:10px; display:flex;flex-direction:column">'
        +    '<p>HHAuto : v'+GM_info.script.version+'</p>'
        +    '<p>'+getTextForUI("DebugFileText","elementText")+'</p>'
        +    '<div style="display:flex;flex-direction:row">'
        +     '<div class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("saveDebug","tooltip")+'</span><label class="myButton" id="saveDebug">'+getTextForUI("saveDebug","elementText")+'</label></div>'
        +    '</div>'
        +    '<p>'+getTextForUI("DebugResetTimerText","elementText")+'</p>'
        +    '<div style="display:flex;flex-direction:row">'
        +     '<div style="padding-right:30px"class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("timerResetButton","tooltip")+'</span><label class="myButton" id="timerResetButton">'+getTextForUI("timerResetButton","elementText")+'</label></div>'
        +     '<div style="padding-right:10px" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("timerResetSelector","tooltip")+'</span><select id="timerResetSelector"></select></div>'
        +     '<div class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("timerLeftTime","tooltip")+'</span><span id="timerLeftTime">'+getTextForUI("timerResetNoTimer","elementText")+'</span></div>'
        +    '</div>'
        +    '<p>'+getTextForUI("DebugOptionsText","elementText")+'</p>'
        +    '<div style="display:flex;flex-direction:row">'
        +     '<div style="padding-right:30px" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("DeleteTempVars","tooltip")+'</span><label class="myButton" id="DeleteTempVars">'+getTextForUI("DeleteTempVars","elementText")+'</label></div>'
        +     '<div class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("ResetAllVars","tooltip")+'</span><label class="myButton" id="ResetAllVars">'+getTextForUI("ResetAllVars","elementText")+'</label></div>'
        +    '</div>'
        +  '</div>'
        fillHHPopUp("DebugMenu",getTextForUI("DebugMenu","elementText"), debugDialog);
        $("#DeleteTempVars").on("click", function(){
            debugDeleteTempVars();
            // C1: safeReload waits for any in-flight game AJAX (e.g. an
            // ongoing autoLoop tick) to settle before reloading; otherwise
            // the user-triggered reload could cancel an open POST and
            // leave the server with a half-applied state.
            safeReload();
        });
        $("#ResetAllVars").on("click", function(){
            debugDeleteAllVars();
            safeReload();
        });
        $("#saveDebug").on("click", saveHHDebugLog);

        $("#timerResetButton").on("click", function(){
            const timerSelector = <HTMLSelectElement>document.getElementById("timerResetSelector");
            if (timerSelector.options[timerSelector.selectedIndex].text !== getTextForUI("timerResetNoTimer","elementText") && timerSelector.options[timerSelector.selectedIndex].text !== getTextForUI("timerResetSelector","elementText"))
            {
                const sMenu = document.getElementById("sMenu");
                if(sMenu != null) sMenu.style.display = "none";
                maskHHPopUp();
                setTimer(timerSelector.options[timerSelector.selectedIndex].text,0);
                timerSelector.selectedIndex = 0;
            }
        });
        $(document).on('change',"#timerResetSelector", function() {
            const timerSelector = <HTMLSelectElement>document.getElementById("timerResetSelector");
            if (timerSelector.options[timerSelector.selectedIndex].text !== getTextForUI("timerResetNoTimer","elementText")  && timerSelector.options[timerSelector.selectedIndex].text !== getTextForUI("timerResetSelector","elementText"))
            {
                $("#timerLeftTime").text(getTimeLeft(timerSelector.options[timerSelector.selectedIndex].text));
            }
            else
            {
                $("#timerLeftTime").text( getTextForUI("timerResetNoTimer","elementText"));
            }
        });
        // Add Timer reset options
        const timerOptions = <HTMLSelectElement>document.getElementById("timerResetSelector");
        var countTimers=0;
        const optionElement = document.createElement("option");
        optionElement.value = countTimers+'';
        optionElement.text = getTextForUI("timerResetSelector","elementText");
        countTimers++;
        timerOptions.add(optionElement);

        for (const i2 in Timers) {
            const optionElement = document.createElement("option");
            optionElement.value = countTimers+'';
            countTimers++;
            optionElement.text = i2;
            timerOptions.add(optionElement);
        };

        if(countTimers === 1)
        {
            const optionElement = document.createElement("option");
            optionElement.value = countTimers+'';
            optionElement.text = getTextForUI("timerResetNoTimer","elementText");
            timerOptions.add(optionElement);
        }

    });

    document.querySelectorAll("div#sMenu input[pattern]").forEach((currentInputElement) =>
                                                                  {
        const currentInput = <HTMLInputElement>currentInputElement;
        // A pattern cannot say "no code twice", so the one field where a
        // repeat is ambiguous gets a second opinion before every check
        // (#1844). setCustomValidity feeds straight into checkValidity, so
        // the red below needs no special case.
        const extraCheck = EXTRA_FIELD_VALIDATORS[currentInput.id];
        const applyExtraCheck = () => {
            if (extraCheck) currentInput.setCustomValidity(extraCheck(currentInput.value));
        };
        currentInput.addEventListener('input', () => {
            currentInput.style.backgroundColor = "";
            applyExtraCheck();
            currentInput.checkValidity();
        });

        currentInput.addEventListener('invalid', () => {
            currentInput.style.backgroundColor = "red";
        });
        applyExtraCheck();
        currentInput.checkValidity();
    });



    // Don't re-enable autoLoop if a harem tool flow (Stuff Team, Give XP, etc.)
    // is in progress — these multi-page flows rely on autoLoop staying disabled
    // to prevent action handlers from interrupting with page navigations.
    if (!toolMode.read()) {
        setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "true");
    }
    if (typeof getStoredValue(HHStoredVarPrefixKey+TK.freshStart) == "undefined" || isNaN(Number(getStoredValue(HHStoredVarPrefixKey+TK.autoLoopTimeMili)))) {
        setDefaults(true);
    }

    if (isBurstActive())
    {
        market.onActiveStart();
        heroStats.onActiveStart();
    }

    if (readNutakuData() && window.top)
    {
        function Alive()
        {
            if(window.top) window.top.postMessage({ImAlive:true},'*');
            if (getStoredValue(HHStoredVarPrefixKey+TK.autoLoop) =="true")
            {
                setTimeout(Alive,2000);
            }
        }
        Alive();
    }
    if (getStoredJSON(HHStoredVarPrefixKey+TK.LastPageCalled, {page:'', dateTime:0}).page?.indexOf(".html") > 0 )
    {
        setStoredValue(HHStoredVarPrefixKey+TK.LastPageCalled, JSON.stringify({page:getPage(), dateTime:nowMs()}));
    }
    if (getStoredJSON(HHStoredVarPrefixKey+TK.LastPageCalled, {page:'', dateTime:0}).page === ConfigHelper.getHHScriptVars("pagesIDHome"))
    {
        deleteStoredValue(HHStoredVarPrefixKey+TK.LastPageCalled);
    }
    // getPage() is a pure read, so a bootstrap has to opt into halting on a
    // missing game root explicitly -- hence the `true` argument.
    if (getPage(true) === "")
    {
        haltScript("game root element missing on startup");
        return;
    }

    // Did the game serve the event tab the last navigation asked for (#1925)?
    checkNavigationAnswer();
    watchHistoryRestore();

    // Version-gated popups: show but don't block autoLoop
    if (FeaturePopupService.shouldShowPopup()) {
        FeaturePopupService.showPopup();
    }

    if (SurveyService.shouldShowSurvey()) {
        SurveyService.showSurveyPopup();
    }

    // Cold-start delay: if the script has been idle for a while (tab in
    // background, hibernation, slow first paint) give the page extra
    // time before the first navigation, otherwise the very first
    // gotoPage() can race the server's rate-limit window (issue #1598).
    let initialDelayMs: number = NORMAL_START_DELAY_MS;
    try {
        const last = getStoredJSON(HHStoredVarPrefixKey + TK.LastPageCalled, { page: '', dateTime: 0 });
        const lastTs = typeof last?.dateTime === 'number' ? last.dateTime : 0;
        if (lastTs > 0 && (nowMs() - lastTs) > COLD_START_THRESHOLD_MS) {
            initialDelayMs = COLD_START_DELAY_MS;
            logHHAuto('Cold start detected (last activity > ' + Math.round(COLD_START_THRESHOLD_MS/1000) + 's ago), delaying first autoLoop by ' + initialDelayMs + 'ms');
        }
    } catch { /* fall back to normal delay */ }
    setTimeout(autoLoop, initialDelayMs);

    // Manual survey button
    $("#settingsSurvey").on("click", function() {
        SurveyService.showSurveyPopup();
    });

    // Settings-area order (menu reorder) button
    $("#menuOrder").on("click", function() {
        MenuOrderService.showPopup();
    });

    // Menu density, and layout (tab rail vs one stacked list). Applied
    // immediately -- the panes keep their DOM, so nothing has to be rebuilt or
    // reloaded. The values themselves are persisted by the generic binding in
    // addEventsOnMenuItems.
    $("#menuCompact").on("change", function() {
        applyMenuDensity((<HTMLInputElement>this).checked);
    });
    $("#menuSingleColumn").on("change", function() {
        applyMenuLayout((<HTMLInputElement>this).checked);
    });

    // Block order (pipeline reorder) button
    $("#blockOrder").on("click", function() {
        PipelineOrderService.showPopup();
    });

    GM_registerMenuCommand(getTextForUI("translate","elementText"),manageTranslationPopUp);

};
