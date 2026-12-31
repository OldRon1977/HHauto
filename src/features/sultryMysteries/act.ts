// act.ts -- the shop refresh and the grid run of Sultry Mysteries.
//
// The grid automation is a pipeline block of its own and is deliberately not
// started by the event parser: that runs on every tick that re-parses the event
// page, which would start one click chain per tick.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { randomPause } from "../../core/randomPause";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { gotoPage, safeReload } from "../../game/PageNavigationService";
import {
    findGridTab, findLockedSquare, findNewGridButton, findRewardPopupButton, findShopTab, GridSquare,
    hasUnlockedSquare, isGridShown, readGrid, readKeyAmount, readRewardsList, readShopCountdownText,
    readSquaresRequiredForRefresh, RewardsList,
} from "../../game/sultryMysteriesPage";
import { convertTimeToInt } from "../../game/timerText";
import { calculateProgress, chooseNextAction, countOpenSquares } from "./decide";
import { rewardsToFind, shopRefreshEnabled, staleGridReloadAtMs } from "./state";

// How long to wait before looking for keys again once the grid ran dry.
// Keys are not granted passively -- they drop from the last Daily Goals
// chest and from villains -- so there is no point in checking more often,
// and the script should not sprint off the moment a single key appears.
const NO_KEYS_RETRY_SECONDS = 3600;

// A reload for a refused square counts as "just tried" for this long. A second
// refusal inside the window pauses the grid instead of reloading again.
const STALE_GRID_RELOAD_WINDOW_MS = 120_000;

/**
 * True while a grid run is clicking its way through the board. Guards against
 * the pipeline starting a second, parallel run on the same page load (see
 * workGrid). Reset by every page load.
 */
let autoOpenRunning = false;

export function isWorkingGrid(): boolean {
    return autoOpenRunning;
}

/** Looks at the shop tab to read when the shop changes, when that is due. */
export function refreshShop(): void {
    if (!shopRefreshEnabled.read() || !checkTimer("eventSultryMysteryShopRefresh")) return;
    logHHAuto("Refresh sultry mysteries shop content.");

    const shopTab = findShopTab();
    const gridTab = findGridTab();
    shopTab.trigger('click');
    void readShopRefreshTime(gridTab);
}

async function readShopRefreshTime(gridTab: JQuery<HTMLElement>): Promise<void> {
    await randomPause(300, 500); // Wait tab switch and timer init
    setTimer('eventSultryMysteryShopRefresh', convertTimeToInt(readShopCountdownText()) + randomInterval(60, 180));
    await randomPause(800, 1200);
    gridTab.trigger('click');
}

/**
 * Close the reward popup the game shows after each opened square.
 *
 * Not closeRewardPopupIfAny: that one hands a blue redirect-to-harem button
 * over to the purple one, this one clicks it (see the header of
 * mechanics/rewardPopup.ts).
 */
function closeSquareRewardPopup(): void {
    const button = findRewardPopupButton();
    if (button.length > 0) {
        logHHAuto("Sultry Mysteries: closing square reward popup.");
        button.trigger('click');
    }
}

/** Park the automation until keys can plausibly have been earned again. */
function scheduleKeyCheck(reason: string): void {
    const retryIn = NO_KEYS_RETRY_SECONDS + randomInterval(60, 300);
    logHHAuto(`Sultry Mysteries auto-open paused (${reason}), checking for keys again later.`);
    setTimer('eventSultryMysteryAutoOpen', retryIn);
}

function logProgress(grid: GridSquare[], rewardsList: RewardsList, selectedTypes: string[]): void {
    const opened = countOpenSquares(grid);
    const required = readSquaresRequiredForRefresh();
    const progress = calculateProgress(rewardsList, grid, selectedTypes)
        .map((entry) => `${entry.type} ${entry.found}/${entry.total}`)
        .join(', ');
    logHHAuto(`Sultry Mysteries grid: ${opened}/${required} squares opened, keys: ${readKeyAmount()}${progress ? `, goal: ${progress}` : ', no reward goal set'}.`);
}

/**
 * End the run and hand the page back. Not called on the reload paths: there the
 * reload discards the flag along with the page.
 */
function stopRun(reason: string): void {
    autoOpenRunning = false;
    scheduleKeyCheck(reason);
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
}

/**
 * The game rebuilds the grid from the ajax response into a module-local
 * variable and leaves sm_event_data.event_data.progression.grid pointing at the
 * old board, so the only way to keep reading a truthful state is to reload the
 * page. Confirm the board actually reset first: reloading on a click that did
 * nothing would land on the same state and ask for a new grid again.
 */
async function regenerateGrid(): Promise<void> {
    logHHAuto("Sultry Mysteries: generating a new grid.");
    findNewGridButton().trigger('click');

    await randomPause(800, 1200);
    for (let attempts = 0; hasUnlockedSquare() && attempts < 10; attempts++) {
        await randomPause(300, 500);
    }
    if (!hasUnlockedSquare()) {
        safeReload();
        return;
    }
    logHHAuto("Sultry Mysteries: the grid was not regenerated, stopping.");
    stopRun("grid not regenerated");
}

/** Opens one square. False ends the run: the page is left or loaded again. */
async function openSquare(idSquare: number): Promise<boolean> {
    if (findLockedSquare(idSquare).length <= 0) {
        logHHAuto(`Sultry Mysteries: square ${idSquare} is no longer clickable, stopping.`);
        stopRun("square not clickable");
        return false;
    }

    logHHAuto(`Sultry Mysteries: opening square ${idSquare}.`);
    findLockedSquare(idSquare).trigger('click');

    // Wait for the game to swap the square to "unlocked" before the next
    // click; the open request is in flight until then and the delegated
    // handler would happily fire twice.
    await randomPause(500, 800);
    for (let attempts = 0; findLockedSquare(idSquare).length > 0 && attempts < 20; attempts++) {
        await randomPause(300, 500);
    }

    if (findLockedSquare(idSquare).length > 0) {
        // The page's grid and key count can be older than the server's:
        // measured 2026-09-14, three loads within three minutes read 0, 10 and
        // 0 keys on an unchanged grid, and a reported run clicked a square the
        // server refused ("You can't open this square"). One reload reads the
        // board anew; only a second refusal right after it pauses the grid.
        const lastReload = staleGridReloadAtMs.read();
        if (lastReload === undefined || !(nowMs() - lastReload < STALE_GRID_RELOAD_WINDOW_MS)) {
            logHHAuto(`Sultry Mysteries: square ${idSquare} did not open, reloading the grid.`);
            staleGridReloadAtMs.write(nowMs());
            safeReload();
            return false;
        }
        staleGridReloadAtMs.clear();
        logHHAuto(`Sultry Mysteries: square ${idSquare} did not open after a reload, stopping.`);
        stopRun("square did not open");
        return false;
    }
    staleGridReloadAtMs.clear();
    closeSquareRewardPopup();
    return true;
}

/**
 * The goal is read once per run; grid, keys and threshold before every step, so
 * keys won from the grid itself are spent right away.
 */
async function runGrid(): Promise<void> {
    const rewardsList = readRewardsList();
    const selectedTypes = rewardsToFind.read();
    logProgress(readGrid(), rewardsList, selectedTypes);
    autoOpenRunning = true;

    for (;;) {
        const action = chooseNextAction({
            grid: readGrid(),
            rewardsList,
            selectedTypes,
            keys: readKeyAmount(),
            squaresRequiredForRefresh: readSquaresRequiredForRefresh(),
        });

        if (action.kind === 'wait') {
            stopRun(action.reason === 'no_keys' ? 'out of keys' : 'grid fully opened');
            return;
        }
        if (action.kind === 'regenerate') {
            await regenerateGrid();
            return;
        }
        if (!await openSquare(action.idSquare)) return;
        await randomPause(600, 1000);
    }
}

/**
 * Work the grid: open squares in checkerboard order while keys last, and
 * regenerate the grid once it is allowed and the selected rewards have all been
 * found. Returns true while it is busy.
 */
export function workGrid(eventId: string): boolean {
    // The pipeline block calls this on every tick while a run is still
    // clicking through the board. Without this guard every call starts its own
    // click chain: squares open in parallel with requests still in flight,
    // "Generate new grid" fires repeatedly, and the retry timer is written
    // several times. One run at a time.
    if (autoOpenRunning) return true;

    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDEvent")) {
        logHHAuto("Switching to Sultry Mysteries screen.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDEvent"), { tab: eventId });
        return true;
    }

    if (!isGridShown()) {
        // Shop tab is showing (or the page is still building the grid).
        if (findGridTab().length > 0) {
            logHHAuto("Switching to Sultry Mysteries grid tab.");
            findGridTab().trigger('click');
            return true;
        }
        scheduleKeyCheck("grid not available");
        return false;
    }

    // Not awaited: the first step runs at once, the rest between pauses.
    // A failed run must end as well, or it holds the slot until the page is loaded again.
    runGrid().catch((error: unknown) => {
        logHHAuto(`Sultry Mysteries: the grid run failed: ${error}`);
        stopRun("error");
    });
    return true;
}
