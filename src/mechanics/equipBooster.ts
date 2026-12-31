// equipBooster.ts -- putting on a booster the player owns.
//
// The auto-loop stands still from the request to the answer. A refused equip
// means that the stored list of equipped boosters is wrong, most likely because
// another tab has equipped one, so the list is read anew after it.
//
// app/stateSetup.ts loads this file, so that the count is registered.
import { logHHAuto } from "../core/log/log";
import { randomInterval } from "../core/random";
import { kickAutoLoop } from "../core/scheduler/autoLoopKick";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { defineState } from "../core/state/defineState";
import { numberType } from "../core/state/stateTypes";
import { checkTimer, setTimer } from "../core/timers/timers";
import { watchForRefusal } from "../game/ajax";
import { ConfigHelper } from "../game/ConfigHelper";
import { sendBoosterEquip } from "../game/market";
import type { BoosterItem } from "./boosterInventory";
import { isBoosterOwned, SANDALWOOD } from "./boosterInventory";
import { distrustEquippedBoosters, stopReadingSlots } from "./equippedBoosters";

const ANSWER_TIMEOUT_MS = 15_000;
const COOLDOWN_TIMER = "nextBoosterEquipTime";
const COOLDOWN_SECONDS = 5 * 60;

/**
 * Failed equips of Sandalwood since the last one that worked or that switched
 * a setting off. Of Sandalwood alone: three of them switch its setting off (sandalwood.ts), which a refusal
 * of another booster must not do (#1874).
 */
export const sandalwoodFailures = defineState({
    key: "Temp_sandalwoodFailure", kind: "session", type: numberType, default: 0,
});

/** True for a while after a failed equip. */
export function isEquipOnCooldown(): boolean {
    return !checkTimer(COOLDOWN_TIMER);
}

export function startEquipCooldown(): void {
    setTimer(COOLDOWN_TIMER, COOLDOWN_SECONDS);
    logHHAuto(`Booster equip cooldown set for ${COOLDOWN_SECONDS} seconds`);
}

/** Resolves to whether the booster is on now. */
export async function equipBooster(booster: BoosterItem): Promise<boolean> {
    const { identifier, name } = booster;
    if (!isBoosterOwned(identifier)) {
        logHHAuto(`Booster ${name} not in inventory`);
        return false;
    }
    const itemId = ConfigHelper.getHHScriptVars(`boosterId_${identifier}`, false) || booster.id_item;
    autoLoopEnabled.write(false);
    logHHAuto(`Equip ${name} (id_item=${itemId}), setting autoloop to false`);

    return new Promise((resolve) => {
        let isSettled = false;
        const settle = (isEquipped: boolean, reason: string) => {
            if (isSettled) return;
            isSettled = true;
            clearTimeout(timeout);
            stopRefusalWatch();
            logHHAuto(`Equip ${name}: ${reason}`);
            if (isEquipped) {
                stopReadingSlots();
            } else {
                distrustEquippedBoosters();
                if (identifier === SANDALWOOD) sandalwoodFailures.write(sandalwoodFailures.read() + 1);
            }
            autoLoopEnabled.write(true);
            kickAutoLoop(randomInterval(500, 800));
            resolve(isEquipped);
        };
        // Neither callback may ever run, seen when the changed address met a navigation.
        const timeout = setTimeout(() => settle(false, "no answer after 15 s"), ANSWER_TIMEOUT_MS);
        const stopRefusalWatch = watchForRefusal(() => settle(false, "the game refused it (error popup)"));
        sendBoosterEquip(itemId,
            (answer) => settle(Boolean(answer.success), `the game answered ${JSON.stringify(answer)}`),
            (error) => settle(false, `the request failed: ${error}`));
    });
}
