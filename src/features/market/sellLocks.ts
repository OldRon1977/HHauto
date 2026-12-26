// sellLocks.ts -- The locks of the sell dialog on the slots of the armor
// inventory: the attribute menuSellLocked and the mark drawn on the slot. A
// locked slot is not sold. The rules behind them are in sellPresets.ts.

import { POWER_CALC_IMAGES } from "../../core/images";
import { findArmorSlots, findLockedArmorSlots, findSelectedArmorSlots } from "../../game/marketPage";
import {
    armorIdFromSlotData, isSlotLocked, readSellPresets, ruleKeyFromSlotData, setLockOverride, storeSellPresets,
} from "./sellPresets";

function setSlotLock(slot: HTMLElement, lock: boolean): void {
    const isLocked = slot.hasAttribute("menuSellLocked");
    if (lock && !isLocked) {
        slot.setAttribute("menuSellLocked", "");
        $(slot).prepend('<img class="menuSellLocked" style="position:absolute;width:32px;height:32px" src="' + POWER_CALC_IMAGES.minus + '">');
    } else if (!lock && isLocked) {
        slot.removeAttribute("menuSellLocked");
        slot.querySelector("img.menuSellLocked")?.remove();
    }
}

/**
 * Lock every loaded slot the stored rules and exceptions lock, and unlock the
 * others. Runs whenever slots may have appeared: on the page, after each
 * inventory page the market loads, after a change.
 */
export function applyStoredLocks(): void {
    const presets = readSellPresets();
    findArmorSlots().each(function () {
        const d = this.getAttribute('data-d') || '';
        setSlotLock(this, isSlotLocked(presets, ruleKeyFromSlotData(d), armorIdFromSlotData(d)));
    });
}

/** The Lock button: all selected slots get the opposite of the first one's lock. */
export function toggleSelectedLock(): void {
    const selected = findSelectedArmorSlots();
    if (selected.length === 0) return;
    const toLock = selected[0].getAttribute("menuSellLocked") === null;
    const presets = readSellPresets();
    selected.each(function () {
        const d = this.getAttribute('data-d') || '';
        const id = armorIdFromSlotData(d);
        if (id !== null) presets.lockOverrides = setLockOverride(presets, ruleKeyFromSlotData(d), id, toLock);
        setSlotLock(this, toLock);
    });
    storeSellPresets(presets);
}

/** The Mask button: hides the locked slots, or shows them again. */
export function toggleLockedVisibility(): void {
    findLockedArmorSlots().each(function () {
        $(this).parent().toggle();
    });
}

/** The slots that can be sold: filled, not locked, not mythic. */
export function findSellableSlots(): JQuery<HTMLElement> {
    return findArmorSlots().filter(':not([menuSellLocked]):not(.mythic)');
}
