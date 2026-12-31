// upgradeRun.ts -- an upgrade run: how it starts, how it gets from one item to
// the next, and the ways it ends. The work on a single item is in levelItem.ts.
//
// A run is a queue in the storage, because every item is a page of its own. It
// stands under the work pause on every page it passes, so no block takes the
// player off the market or the run off the upgrade page.

import { nowMs } from "../../core/clock";
import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import type { State } from "../../core/state/defineState";
import { ConfigHelper } from "../../game/ConfigHelper";
import { GIRL_UPGRADE_PAGE, HERO_UPGRADE_PAGE, openUpgradePage } from "../../game/gearUpgradePage";
import type { UpgradePage } from "../../game/gearUpgradePage";
import { gotoPage } from "../../game/PageNavigationService";
import { girlUpgradeQueue, heroUpgradeQueue, isArmorTabWanted } from "./state";
import type { UpgradeQueueEntry } from "./state";

export interface UpgradeRun {
    page: UpgradePage;
    queue: State<UpgradeQueueEntry[]>;
    /** Where the player started it and where it ends. */
    zone: "team" | "gear";
}

/** "Upgrade Gear". At the cap the game goes to the market, which hands the
 *  queue on. */
export const HERO_RUN: UpgradeRun = { page: HERO_UPGRADE_PAGE, queue: heroUpgradeQueue, zone: "gear" };

/** "Level-up gear". At the cap the game goes to /girl/<id>?resource=equipment
 *  (measured in mythic_equipment.js), so the girl page hands the queue on. */
export const GIRL_RUN: UpgradeRun = { page: GIRL_UPGRADE_PAGE, queue: girlUpgradeQueue, zone: "team" };

/** How long a queue may sit untouched before the hand-over forgets it.
 *  Long enough to survive the navigation the Start button triggers. */
const STALE_QUEUE_MS = 90_000;

/** How often the hand-over may open the same item before giving up on it. Two
 *  chances, because the first may be the hand-over after the game's own
 *  redirect and the second a genuine retry; a third means the page is not
 *  opening at all, and the two pages would send the player back and forth
 *  forever. */
const MAX_OPEN_TRIES = 3;

/** One navigation per page load. The page handler runs on every tick, and
 *  `location.href` does not take effect before the next one -- without this
 *  the tries would be spent waiting for the browser. */
let isLeaving = false;

/** Writes the queue and leaves for the first item. */
export function startRun(run: UpgradeRun, items: Omit<UpgradeQueueEntry, "startedAt" | "tries">[], workPause: WorkPauseControl): void {
    run.queue.write(items.map((item) => ({ ...item, startedAt: nowMs() })));
    workPause.start(run.zone);
    const { moneyToKeep } = items[0];
    logHHAuto(`Gear: queued ${items.length} item(s) for upgrade${moneyToKeep === undefined ? '' : `, keeping ${moneyToKeep} money`};`
        + ' going to the upgrade page.');
    openUpgradePage(run.page, items[0].id);
}

/** Leaves the queue for the page the run lands on next, as if just started. */
export function storeRest(run: UpgradeRun, rest: UpgradeQueueEntry[]): void {
    run.queue.write(rest.map((entry) => ({ ...entry, startedAt: nowMs(), tries: 0 })));
}

/**
 * Carries the run on from the page the game lands on, or forgets it.
 *
 * At the cap the game leaves the upgrade page by itself, so the hand-over to
 * the next item cannot happen there: the queue is written before that, and
 * this opens whatever it left.
 *
 * An old queue is dropped instead: being here with one means the run is over
 * one way or another. The age check is what keeps that from eating the queue
 * the Start button just wrote, one navigation earlier.
 */
export function continueRun(run: UpgradeRun, workPause: WorkPauseControl): void {
    if (isLeaving) return;
    const queue = run.queue.read();
    if (queue.length === 0) return;

    const [head, ...rest] = queue;
    if (nowMs() - (Number(head?.startedAt) || 0) >= STALE_QUEUE_MS) {
        isLeaving = true;
        abortRun(run, workPause, `dropping a stale upgrade queue (${queue.length} item(s) left);`
            + ' the run is no longer on the upgrade page.');
        return;
    }

    const tries = (Number(head.tries) || 0) + 1;
    if (tries > MAX_OPEN_TRIES) {
        // The upgrade page for this item does not open -- it bounces straight
        // back here, so nothing was spent on it. Skipping it is the only way
        // the rest of the queue gets its turn.
        logHHAuto(`Gear: ${head.name} (slot ${head.slot}) did not open after`
            + ` ${MAX_OPEN_TRIES} attempt(s); skipping it, ${rest.length} item(s) left.`);
        if (rest.length === 0) {
            finishRun(run, workPause, 'nothing left to open.');
            return;
        }
        storeRest(run, rest);
        isLeaving = true;
        openUpgradePage(run.page, rest[0].id);
        return;
    }

    run.queue.write([{ ...head, tries }, ...rest]);
    logHHAuto(`Gear: upgrade run continues with ${head.name} (slot ${head.slot}); ${queue.length} item(s) left.`);
    isLeaving = true;
    openUpgradePage(run.page, head.id);
}

function dropQueue(run: UpgradeRun): void {
    run.queue.write([]);
    autoLoopEnabled.write(true);
}

/** Back to where the run started: "Level-up gear" to the team editor, "Upgrade
 *  Gear" to the market. */
function returnToStart(run: UpgradeRun, workPause: WorkPauseControl): void {
    dropQueue(run);
    // The market opens My Hero on Boosters (measured), and the new stats and
    // HH Gear are on the armor tab.
    if (run.zone === "gear") isArmorTabWanted.write(true);
    workPause.returnToZone();
}

/** The regular end: every queued item is done or skipped. */
export function finishRun(run: UpgradeRun, workPause: WorkPauseControl, message: string): void {
    returnToStart(run, workPause);
    logHHAuto('Gear: upgrade run finished -- ' + message);
}

/**
 * The material or the money does not cover the next level. The rest of the
 * queue goes, and the run goes back where it started, like a finished one: the
 * player left the team page to have the gear levelled and wants to go on there
 * -- Stuff Team is the next step (#1914, ADR-015). Going home instead ended the
 * work pause and left the player to find the way back. The material is one pool
 * for every slot (the girls' upgrade page loads it with girl_equipment_list and
 * no slot_index), so the other items would not get further either.
 */
export function stopShort(run: UpgradeRun, workPause: WorkPauseControl, message: string): void {
    returnToStart(run, workPause);
    logHHAuto('Gear: upgrade run stopped -- ' + message + ' Back to where it started.');
}

/**
 * A run that fails: an item that is not the one queued, an error. The queue
 * goes, and a live run -- one the work pause still stands for -- ends the pause
 * and goes home, where the blocks take over (#1888). Left on the upgrade page,
 * the player found the automation standing still.
 *
 * A queue found stale with no pause standing belongs to a run that ended long
 * ago; dropping it is all, the player is on a page of their choice. The same
 * with `goHome` false: the player opened another item by hand.
 */
export function abortRun(run: UpgradeRun, workPause: WorkPauseControl, message: string, goHome = true): void {
    dropQueue(run);
    const isLive = workPause.isActive();
    if (isLive) workPause.end('an upgrade run stopped');
    const isGoingHome = isLive && goHome;
    logHHAuto('Gear: upgrade run stopped -- ' + message + (isGoingHome ? ' Going home.' : ''));
    if (isGoingHome) gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
}
