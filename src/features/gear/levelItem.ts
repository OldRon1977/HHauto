// levelItem.ts -- the work on an upgrade page: Auto Select, then Level-up, until
// the item is capped or the material or the money runs out.
//
// Auto Select is the game's own material picker, and the Level-up button only
// lights up once it has covered the requirement. Nothing here counts material
// or reimplements the cost curve.

import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { randomPause } from "../../core/randomPause";
import {
    clickAutoSelect, clickLevelUp, countMaterialSlots, findOpenUpgradePage, isLevelUpEnabled, openUpgradePage,
    parseRequirement, readLevelAtLoad, readLevelUpCost, scrollMaterialToEnd,
} from "../../game/gearUpgradePage";
import { HeroHelper } from "../../game/HeroHelper";
import { runAlone } from "./runAlone";
import type { UpgradeQueueEntry } from "./state";
import { decideNextLevelUp } from "./upgrade";
import { GIRL_RUN, HERO_RUN, abortRun, finishRun, stopShort, storeRest } from "./upgradeRun";
import type { UpgradeRun } from "./upgradeRun";

/** How often the material list may be scrolled before accepting that nothing
 *  more arrives. The game pages it in batches (measured: 100 slots on arrival,
 *  299 after scrolling to the end) and the test account held 1614 armors, so
 *  this has to allow a lot of passes; it bounds a changed page, not a normal
 *  inventory. */
const MAX_MATERIAL_SCROLLS = 60;

/** How many scroll passes between two Auto Select attempts while the list is
 *  still filling. Asking after every pass would add its own wait to each of
 *  the 60, which is the cost paid in the case that needs the passes least --
 *  the one where the material never suffices. Asking every fifth pass ends the
 *  common case within seconds and adds twelve attempts to the rare one. */
const AUTO_SELECT_EVERY = 5;

export function isUpgradePageOpen(): boolean {
    return findOpenUpgradePage() !== null;
}

/** Does nothing at all while the queue is empty, which is the state unless the
 *  player started a run. */
export async function workOnUpgradePage(workPause: WorkPauseControl): Promise<void> {
    const page = findOpenUpgradePage();
    const run = [HERO_RUN, GIRL_RUN].find((candidate) => candidate.page === page);
    if (run === undefined) return;
    const queue = run.queue.read();
    if (queue.length === 0) return;
    await runAlone(async () => {
        try {
            await levelItem(run, queue, workPause);
        } catch (error) {
            abortRun(run, workPause, 'error: ' + error);
        }
    });
}

async function selectMaterial(): Promise<void> {
    clickAutoSelect();
    await randomPause(700, 1200);
}

async function levelItem(run: UpgradeRun, [head, ...rest]: UpgradeQueueEntry[], workPause: WorkPauseControl): Promise<void> {
    const { maxLevel, readItemId } = run.page;
    const shownId = readItemId();
    if (shownId !== head.id) {
        // Someone navigated by hand, or the queue is stale. Acting here would
        // spend material on an item nobody asked for.
        abortRun(run, workPause, `the page shows item ${shownId}, the queue expects ${head.id}. Stopped without spending anything.`, false);
        return;
    }

    const required = parseRequirement(document.body.innerText, maxLevel);
    logHHAuto(`Gear: upgrading ${head.name} (slot ${head.slot}), level`
        + ` ${readLevelAtLoad()}. Game asks ${required.toNextLevel ?? '?'}`
        + ` material for the next level, ${required.toMaxLevel ?? '?'} to reach the cap.`);

    // Level and money are read once and counted from here: the level on the
    // page does not move, and whether the game refreshes the hero's money
    // after each call does not matter then. Counting a failed call only makes
    // the run stop early, which is the safe direction.
    const startLevel = Number(readLevelAtLoad()) || 0;
    const moneyAtLoad = HeroHelper.getMoney();
    let levelsDone = 0;
    let spent = 0;

    // The queue is handed on before the level that reaches the cap, not after:
    // the game leaves this page the moment an item is capped, so nothing below
    // that click is guaranteed to run. After the last item there is no next
    // page to clean up either, so the run ends here too.
    let isHandedOver = false;
    const handOver = (messageAtEnd: string) => {
        if (isHandedOver) return;
        isHandedOver = true;
        if (rest.length === 0) {
            finishRun(run, workPause, messageAtEnd);
            return;
        }
        storeRest(run, rest);
        logHHAuto(`Gear: moving on to ${rest[0].name} (slot ${rest[0].slot}).`);
    };

    for (;;) {
        await selectMaterial();
        if (!isLevelUpEnabled()) await loadMaterial();

        const cost = readLevelUpCost();
        const verdict = decideNextLevelUp({
            currentLevel: startLevel + levelsDone,
            levelUpEnabled: isLevelUpEnabled(),
            maxLevel,
            money: head.moneyToKeep === undefined ? undefined
                : { available: moneyAtLoad - spent, cost, keep: head.moneyToKeep },
        });
        if (!verdict.go) {
            logHHAuto(`Gear: stopping on ${head.name} after ${levelsDone} level(s) -- ${verdict.reason}.`);
            if (!verdict.done) {
                stopShort(run, workPause, verdict.reason + '.');
                return;
            }
            handOver('every queued item is done.');
            break;
        }

        if (startLevel + levelsDone + 1 >= maxLevel) {
            handOver(`${head.name} reaches level ${maxLevel} with the level-up going out now.`);
        }
        clickLevelUp();
        levelsDone++;
        spent += cost;
        await randomPause(1500, 2500);
        logHHAuto(`Gear: ${head.name} is now level ${startLevel + levelsDone} (${levelsDone} level(s) this run).`);
    }

    if (rest.length > 0) openUpgradePage(run.page, rest[0].id);
}

/**
 * A dark Level-up button is not proof that the material is spent. The game
 * renders the material list in batches and loads the next one only while it is
 * scrolled, and Auto Select picks from what is rendered -- so an unscrolled
 * list reads as "not enough material" for a level the stock covers. It shows
 * up around 19 -> 20, where the requirement is largest.
 */
async function loadMaterial(): Promise<void> {
    const countBefore = countMaterialSlots();
    await scrollUntilEnough();
    logHHAuto(`Gear: material list ${countBefore} -> ${countMaterialSlots()} piece(s) after scrolling;`
        + (isLevelUpEnabled() ? ' Auto Select covers the next level.' : ' still not enough for the next level.'));
}

/**
 * Scrolls the material list until Auto Select can cover the next level, or
 * until the game stops adding to it.
 *
 * It stops at "enough", not at "everything". Scrolling the list to its end
 * regardless was the whole cost of a level: the requirement is usually covered
 * a few batches in, and every item in the queue paid the rest again on its own
 * page, which is where the minutes came from.
 *
 * Two idle passes before stopping, not one: a batch that is still in flight
 * when the first pass is counted would otherwise end the loading early, and
 * stopping early is exactly the failure this exists to remove.
 *
 * The pieces that arrived after the last Auto Select get one more at the end.
 */
async function scrollUntilEnough(): Promise<void> {
    let count = countMaterialSlots();
    let countAtLastSelect = count;
    let idlePasses = 0;
    for (let pass = 1; pass <= MAX_MATERIAL_SCROLLS && idlePasses < 2; pass++) {
        scrollMaterialToEnd();
        await randomPause(600, 900);

        const newCount = countMaterialSlots();
        if (newCount === count) {
            idlePasses++;
            continue;
        }
        idlePasses = 0;
        count = newCount;

        if (pass % AUTO_SELECT_EVERY === 0) {
            await selectMaterial();
            if (isLevelUpEnabled()) return;
            countAtLastSelect = count;
        }
    }
    if (idlePasses < 2) {
        logHHAuto(`Gear: stopped scrolling the material list at ${count} piece(s) after`
            + ` ${MAX_MATERIAL_SCROLLS} passes; it was still growing.`);
    }
    if (count !== countAtLastSelect) await selectMaterial();
}
