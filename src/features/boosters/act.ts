// act.ts -- equipping the missing boosters, and when to look again. The rules
// are in README.md.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getHHVars } from "../../game/gameVars";
import { gotoPage } from "../../game/PageNavigationService";
import { findBoosterItem, isBoosterInventoryKnown, isBoosterOwned, ownedCounts, ownedItems } from "../../mechanics/boosterInventory";
import { equipBooster } from "../../mechanics/equipBooster";
import { areEquippedBoostersTrusted, boosterAutoEquipEnabled, readEquippedBoosters } from "../../mechanics/equippedBoosters";
import { isConflictRemembered } from "./conflicts";
import { chooseCheckDelay, chooseMissingBoosters, longestRemainingSeconds, parseSlotPlan, USUAL_SLOT_PLAN } from "./decide";
import { equipMythicBoosters, hasEquippableMythic, readMythicList } from "./mythic";
import { slotPlan } from "./state";

function readSlotPlan(): readonly string[] {
    const text = slotPlan.read();
    // An emptied field is no mistake and is not logged.
    if (text === "") return USUAL_SLOT_PLAN;
    const plan = parseSlotPlan(text);
    if (plan) return plan;
    logHHAuto("Auto-equip booster config invalid: " + text + ", falling back to B1;B1;B2;B4");
    return USUAL_SLOT_PLAN;
}

function readMissingBoosters(): string[] {
    const plan = readSlotPlan();
    const serverNow = getHHVars("server_now_ts");
    const active = readEquippedBoosters().normal.filter((booster) => booster.endAt > serverNow);
    return chooseMissingBoosters(plan, active.map((booster) => booster.item?.identifier));
}

/**
 * The next check comes 15 to 45 minutes after the last normal booster has run
 * out; the random part makes the timing look human.
 *
 * The mythic slots are an independent goal and do not wait for that. While a
 * wanted mythic is still equippable the check comes in 5 to 8 minutes, below
 * the ten the stored list is trusted, so that it does not force a market visit
 * every time (#1781). While one waits on a bonus conflict it comes in 45 to 60
 * minutes: a check reads a stale list anew from the market, so an expired
 * clashing booster is noticed even when its end is not tracked from the game's
 * answers (mechanics/gameAnswers.ts).
 */
function scheduleNextCheck(isMythicStillEquippable: boolean, isConflictWaiting: boolean): void {
    const endTimes = readEquippedBoosters().normal.map((booster) => booster.endAt);
    const longestRemaining = longestRemainingSeconds(endTimes, Math.floor(nowMs() / 1000));
    const randomDelay = randomInterval(15 * 60, 45 * 60);
    const normalDelay = longestRemaining + randomDelay;

    let shortDelay: number | undefined;
    if (isMythicStillEquippable) shortDelay = randomInterval(5 * 60, 8 * 60);
    else if (isConflictWaiting) shortDelay = randomInterval(45 * 60, 60 * 60);
    const delay = chooseCheckDelay(normalDelay, shortDelay);

    const minutes = Math.floor(delay / 60);
    if (isMythicStillEquippable && delay < normalDelay) {
        logHHAuto("Auto-equip: Next check in " + minutes
            + " min (shortened: a wanted mythic booster is still equippable, not waiting for the normal boosters to expire).");
    } else if (isConflictWaiting && delay < normalDelay) {
        logHHAuto("Auto-equip: Next check in " + minutes
            + " min (capped: a wanted mythic booster waits on a bonus conflict; re-checking hourly).");
    } else {
        logHHAuto("Auto-equip: Next check in " + minutes + " min (booster expires in "
            + Math.floor(longestRemaining / 60) + " min + " + Math.floor(randomDelay / 60) + " min random delay).");
    }
    setTimer("nextAutoEquipBoosterTime", delay);
}

/** Stops at the first refused equip; true when at least one booster is on now. */
async function equipNormalBoosters(identifiers: string[]): Promise<boolean> {
    let isAnyEquipped = false;
    try {
        for (const identifier of identifiers) {
            const booster = findBoosterItem(identifier);
            if (!booster) {
                logHHAuto("Auto-equip: Could not resolve booster " + identifier + " from market data, skipping.");
                continue;
            }

            if (!isBoosterOwned(booster.identifier)) {
                logHHAuto("Auto-equip: " + booster.name + " (" + booster.identifier + ") not in inventory, skipping.");
                continue;
            }

            if (await equipBooster(booster)) {
                logHHAuto("Auto-equip: Successfully equipped " + booster.name);
                isAnyEquipped = true;
            } else {
                logHHAuto("Auto-equip: Failed to equip " + booster.name + ". Slot may be occupied.");
                break;
            }
        }
    } catch (error) {
        logHHAuto("Auto-equip: Error during equip loop: " + error);
    }
    return isAnyEquipped;
}

/**
 * Equips what is missing and sets the time of the next check. True when
 * something was equipped or the market is being opened to read the boosters.
 */
export async function equipMissingBoosters(): Promise<boolean> {
    logHHAuto("Auto-equip: Cached boosterIdMap = " + JSON.stringify(ownedItems.read()));
    logHHAuto("Auto-equip: Cached haveBooster (qty) = " + JSON.stringify(ownedCounts.read()));

    // The switch is about the normal slots; the mythic ones are on while the list names one.
    const isNormalEquipOn = boosterAutoEquipEnabled.read();
    const priorityList = readMythicList();

    if (!isBoosterInventoryKnown()) {
        logHHAuto("Auto-equip: No booster data from market. Navigating to market first.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
        return true;
    }

    // Another tab or browser may have changed the equipped boosters; a stale
    // list would have us equip into slots that are taken.
    if (!areEquippedBoostersTrusted()) {
        logHHAuto("Auto-equip: boosterStatus is stale or missing. Navigating to market to refresh.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
        return true;
    }

    const isMythicEquipped = priorityList.length > 0 ? await equipMythicBoosters(priorityList) : false;
    // Both asked after the pass: what was just equipped counts as done.
    const isMythicStillEquippable = hasEquippableMythic(priorityList);
    const isConflictWaiting = priorityList.some(isConflictRemembered);

    const missing = isNormalEquipOn ? readMissingBoosters() : [];
    if (missing.length === 0) {
        if (isNormalEquipOn) logHHAuto("Auto-equip: All booster slots active.");
        scheduleNextCheck(isMythicStillEquippable, isConflictWaiting);
        return isMythicEquipped;
    }

    logHHAuto("Auto-equip: Need to equip " + missing.length + " booster(s): " + missing.join(", "));
    const isNormalEquipped = await equipNormalBoosters(missing);
    scheduleNextCheck(isMythicStillEquippable, isConflictWaiting);
    return isMythicEquipped || isNormalEquipped;
}
