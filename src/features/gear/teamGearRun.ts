// teamGearRun.ts -- puts the plan of "Best gear" and "Possibly best gear" on
// the team girls, one call per changed slot.
//
// An item from the inventory goes on at once. An item another girl wears can
// only go on once she has let go of it: when she puts on her own new item the
// game hands the old one back with a new inventory id, and that id is what the
// next girl equips. When no change can go ahead -- two girls swapping, or a
// girl whose item goes to an earlier girl while nothing is left for her -- the
// item is taken off, which also gives its new id (measured). An item a girl
// outside the team wears is only taken off when nothing else can go on.
//
// Stops at the first call the game refuses; what was changed until then stays
// changed. After the run the page reloads, so the hexagons -- and Level-up
// gear, which reads the worn ids from them -- see the new state.

import type { GetText } from "../../core/feature/GetText";
import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { withAutoLoopHeld } from "../../core/scheduler/withAutoLoopHeld";
import { sleep } from "../../core/sleep";
import { canCallGame } from "../../game/ajax";
import { equipGirlArmor, unequipGirlArmor } from "../../game/girlArmor";
import { safeReload } from "../../game/PageNavigationService";
import { countChanges } from "../../mechanics/teamGearPlan";
import type { GearSource, GirlPlan, SlotPlan } from "../../mechanics/teamGearPlan";
import { describeGirlItem } from "./describe";
import { SLOT_LABEL_IDS } from "./labels";

interface PlannedMove {
    girl: GirlPlan;
    slot: SlotPlan;
    source: GearSource;
}

const wornKey = (girlId: number, slot: number) => `${girlId}:${slot}`;

function listMoves(plan: GirlPlan[]): PlannedMove[] {
    return plan.flatMap((girl) => girl.slots.flatMap((slot) =>
        slot.change && slot.chosen && slot.source ? [{ girl, slot, source: slot.source }] : []));
}

/** What each girl of the plan, and each girl who gives an item, wears before
 *  the run. */
function listWornIds(plan: GirlPlan[]): Map<string, number> {
    const wornIds = new Map<string, number>();
    for (const { id_girl, slots } of plan) {
        for (const { slot, current, source } of slots) {
            if (current?.id_girl_armor_equipped !== undefined) {
                wornIds.set(wornKey(id_girl, slot), Number(current.id_girl_armor_equipped));
            }
            if (source?.kind === 'worn') wornIds.set(wornKey(source.fromGirl, slot), source.idEquipped);
        }
    }
    return wornIds;
}

/** Equips the plan and reloads the page. `names` are the girls' names for the
 *  log, by id. */
export async function equipTeamPlan(
    plan: GirlPlan[], names: Map<number, string>,
    getText: GetText, showStatus: (text: string) => void, workPause: WorkPauseControl,
): Promise<void> {
    if (!canCallGame()) {
        showStatus(getText('HHGearAjaxMissing'));
        return;
    }
    let equippedCount = 0;
    let takenOffCount = 0;

    /** Why the run stopped early, null when it got through. */
    const moveItems = async (): Promise<string | null> => {
        const stillWorn = listWornIds(plan);
        // The inventory ids of what the girls have let go of.
        const released = new Map<string, number>();
        const release = (key: string, id: number) => {
            released.set(key, id);
            stillWorn.delete(key);
        };

        let waiting = listMoves(plan);
        while (waiting.length > 0) {
            const blocked: PlannedMove[] = [];
            for (const [index, move] of waiting.entries()) {
                const { girl, slot: { slot, chosen }, source } = move;
                const id = source.kind === 'inventory' ? source.id : released.get(wornKey(source.fromGirl, slot));
                if (id === undefined) {
                    blocked.push(move);
                    continue;
                }
                const openCount = blocked.length + waiting.length - index;
                showStatus(`${equippedCount + 1}/${openCount + equippedCount}: ${girl.name}, ${getText(SLOT_LABEL_IDS[slot])}`);
                const answer = await equipGirlArmor(girl.id_girl, id);
                if (!answer) return `${girl.name}, slot ${slot}: the game refused the item`;
                const own = wornKey(girl.id_girl, slot);
                if (stillWorn.has(own) && answer.releasedId !== undefined) release(own, answer.releasedId);
                equippedCount++;
                logHHAuto(`Team gear: ${girl.name}, slot ${slot} now wears ${describeGirlItem(chosen)}.`);
                await sleep(randomInterval(500, 900));
            }
            const hasProgressed = blocked.length < waiting.length;
            waiting = blocked;
            if (hasProgressed) continue;

            // Nothing can go ahead: take off the first item a waiting girl needs.
            const { source } = waiting[0];
            const owner = source.kind === 'worn' ? wornKey(source.fromGirl, source.slot) : '';
            const idEquipped = stillWorn.get(owner);
            if (source.kind !== 'worn' || idEquipped === undefined) {
                return 'a planned item is neither in the inventory nor still worn';
            }
            const releasedId = await unequipGirlArmor(idEquipped);
            if (releasedId === undefined) return `slot ${source.slot}: the game did not take the item off`;
            release(owner, releasedId);
            takenOffCount++;
            logHHAuto(`Team gear: took slot ${source.slot} off ${names.get(source.fromGirl) ?? source.fromGirl} to hand it on.`);
            await sleep(randomInterval(500, 900));
        }
        return null;
    };

    let stopReason: string | null;
    try {
        stopReason = await withAutoLoopHeld('team gear', moveItems);
    } catch (error) {
        stopReason = String(error);
    }
    workPause.touch('team gear');
    if (stopReason !== null) {
        logHHAuto(`Team gear: stopped after ${equippedCount} item(s) put on, ${takenOffCount} taken off -- ${stopReason}.`);
        showStatus(`${getText('HHTeamGearStopped')} ${equippedCount}/${countChanges(plan)}`);
        return;
    }
    logHHAuto(`Team gear: ${equippedCount} item(s) put on, ${takenOffCount} taken off; reloading.`);
    showStatus(`${getText('HHTeamGearDone')} ${equippedCount}`);
    safeReload(randomInterval(1200, 1800));
}
