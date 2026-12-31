// act.ts -- puts the planned items on, one call at a time.

import { nowMs } from "../../core/clock";
import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { randomPause } from "../../core/randomPause";
import { canCallGame } from "../../game/ajax";
import { equipArmor } from "../../game/heroArmor";
import { safeReload } from "../../game/PageNavigationService";
import { describeItem } from "./describe";
import type { GearPlan } from "./decide";
import { gearSwaps, isArmorTabWanted } from "./state";

const MAX_STORED_SWAPS = 60;

/** Equips the changes of the plan and reloads the page after the last one. */
export async function equipPlan({ changes }: GearPlan, getText: GetText, showStatus: (text: string) => void): Promise<void> {
    if (!canCallGame()) {
        logHHAuto('Gear: shared.general.hh_ajax disappeared, aborting -- nothing was changed.');
        showStatus(getText('HHGearAjaxMissing'));
        return;
    }

    const swaps = gearSwaps.read();
    let doneCount = 0;
    for (const { slot, chosen, current } of changes) {
        const item = chosen!;
        showStatus(`${getText('HHGearEquippingSlot')} ${slot} (${doneCount + 1}/${changes.length})...`);
        const answer = await equipArmor(item);
        if (!answer || answer.success === false) {
            logHHAuto(`Gear: slot ${slot} refused by the game, stopping after ${doneCount} swap(s).`);
            showStatus(`${getText('HHGearRefusedAtSlot')} ${slot}. ${doneCount}/${changes.length}`);
            return;
        }

        const removedId = answer.unequipped_armor?.id_member_armor ?? null;
        swaps.push({
            ts: nowMs(),
            slot,
            equipped: item.id_member_armor,
            equippedName: item.name,
            unequipped: removedId,
            unequippedName: current?.name ?? null,
        });
        // Stored as each swap lands: a run that breaks off keeps its ids.
        gearSwaps.write(swaps.slice(-MAX_STORED_SWAPS));
        logHHAuto(`Gear: slot ${slot} now holds ${describeItem(item)};`
            + ` the item that came off is back in the inventory as id ${removedId ?? 'unknown'}.`);
        doneCount++;

        if (doneCount < changes.length) await randomPause(600, 1200);
    }

    // The game does not redraw the hero's stats after an equip; the
    // reload shows them, as Best gear does on the team page. The work
    // pause holds on the market through it (app/workPause.ts).
    showStatus(`${getText('HHGearDoneReload')} ${doneCount}`);
    logHHAuto(`Gear: finished, ${doneCount} slot(s) changed; reloading.`);
    isArmorTabWanted.write(true);
    safeReload(randomInterval(1200, 1800));
}
