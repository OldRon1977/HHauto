// keepMarks.ts -- "Mark Keepers": stars on the mythics worth keeping, on the
// market and in the material list of the upgrade pages, so everything unmarked
// is safe to spend by hand as upgrade material.
//
// Display only: nothing is equipped, sold or consumed here, and the automation
// never feeds mythics to anything either. Which piece wins is in keep.ts.

import { callItOnce } from "../../core/callItOnce";
import { escapeHtml } from "../../core/escapeHtml";
import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { onMaterialChange, readMaterialSlots } from "../../game/gearUpgradePage";
import { fetchArmorInventory, findInventorySlots } from "../../game/heroArmor";
import { readPlayerClass } from "../../game/HeroHelper";
import { keepKey, keepKeyFromRaw, pickKeepers } from "./keep";
import { showMessage } from "./popup";
import { runAlone } from "./runAlone";
import { keepKeys } from "./state";

// Per page load; a reload starts this file anew.
let isObservingMaterial = false;
let hasLoggedUpgradeMarks = false;

/** The marker is anchored to the slot itself, so it rides along when the list
 *  re-renders a row. */
export function addKeepMarkStyles(slotSelector: string): void {
    GM_addStyle(`${slotSelector}{position:relative;}`
        + '.HHKeepMark{position:absolute;top:0;right:0;width:22px;height:22px;z-index:5;'
        + 'pointer-events:none;background-repeat:no-repeat;background-size:22px 22px;}');
}

const addMaterialStylesOnce = callItOnce(() => addKeepMarkStyles('.slot'));

function addStar(slot: HTMLElement): void {
    const star = document.createElement('div');
    star.className = 'HHKeepMark';
    // The game's own star, same asset the market UI uses.
    star.style.backgroundImage =
        `url("${ConfigHelper.getHHScriptVars('baseImgPath')}/design/ic_star_orange.svg")`;
    slot.appendChild(star);
}

/**
 * Draws the marker on every kept piece of the market and clears it everywhere
 * else. Returns how many markers ended up on screen, which is what tells the
 * log whether the ids actually matched the rendered slots.
 */
function paintMarketMarks(keep: Set<number>): number {
    const slots = findInventorySlots();
    for (const { slot } of slots) $(slot).find('.HHKeepMark').remove();
    const kept = slots.filter(({ id }) => keep.has(id));
    for (const { slot } of kept) addStar(slot);
    return kept.length;
}

/** The "Mark Keepers" entry of the gear menu. */
export function markKeepers(getText: GetText, popup: ScriptPopup): Promise<void> {
    const title = getText('HHGearMarkKeep');
    const text: GetText = (labelId) => escapeHtml(getText(labelId));

    return runAlone(async () => {
        try {
            const playerClass = readPlayerClass();
            if (playerClass === null) {
                showMessage(popup, title, text('HHGearMsgNoClass'));
                return;
            }

            showMessage(popup, title, text('HHGearMsgReading'));
            const inventory = await fetchArmorInventory();
            if (inventory === null) {
                showMessage(popup, title, text('HHGearMsgNoInventoryMark'));
                return;
            }

            const decision = pickKeepers(inventory, playerClass);
            // Stored as level-independent keys, not ids: ids change when a
            // piece is unequipped, and the marks have to survive both the walk
            // to the upgrade page and the levelling itself.
            keepKeys.write(inventory
                .filter(i => decision.keep.has(i.id_member_armor))
                .map(keepKey));
            const painted = paintMarketMarks(decision.keep);
            const freed = inventory.filter(i =>
                !i.equipped && i.rarity === 'mythic' && !decision.keep.has(i.id_member_armor)).length;

            logHHAuto(`Gear [Mark Keepers]: ${decision.keep.size} mythic(s) marked to keep,`
                + ` ${freed} free as material; ${painted} marker(s) drawn.`);
            for (const g of decision.groups) {
                if (g.freed > 0) {
                    logHHAuto(`  slot ${g.slot} ${g.element}: keeping ${g.keptId}, ${g.freed} free`);
                }
            }

            const rows = decision.groups
                .map(g => `<tr><td>${g.slot}</td><td>${g.element}</td><td class="num">${g.freed}</td></tr>`)
                .join('');
            showMessage(popup, title,
                `<p>${text('HHGearMarkedCount')}: ${decision.keep.size}, ${text('HHGearFreeCount')}: ${freed}</p>`
                + `<p>${text('HHGearMarkNote')}</p>`
                + `<table id="HHGearPreview"><tr><th>${text('HHGearColSlot')}</th><th>${text('HHGearColElement')}</th>`
                + `<th>${text('HHGearColFree')}</th></tr>`
                + rows + '</table>');
        } catch (err) {
            logHHAuto('Gear: Mark Keepers failed -- ' + String(err));
        }
    });
}

/**
 * Redraws the keep marks in the upgrade page's material list.
 *
 * This is the page where the material is actually chosen by hand, so it is
 * where the marks matter most -- and it is a different document, so the ones
 * painted on the market are gone. Matching is by key rather than by id: the two
 * pages hand out different id spaces, and a levelled piece keeps its key but
 * changes everything else.
 */
export function showKeepMarks(): void {
    const keys = new Set(keepKeys.read());
    if (keys.size === 0) return;

    const paint = () => {
        for (const { slot, item } of readMaterialSlots()) {
            if (slot.querySelector('.HHKeepMark') !== null) continue;
            const key = item ? keepKeyFromRaw(item) : null;
            if (key !== null && keys.has(key)) addStar(slot);
        }
    };

    addMaterialStylesOnce();

    paint();
    // The page handler runs on every AutoLoop tick, so this says its piece
    // once. It deliberately reports no count: the material list arrives
    // lazily (measured: 100 slots on load, 299 after scrolling to the end),
    // so any number taken here would be the number of pieces that happened
    // to be rendered in the first second, not the number that will be
    // marked.
    if (!hasLoggedUpgradeMarks) {
        hasLoggedUpgradeMarks = true;
        logHHAuto(`Gear: ${keys.size} piece(s) marked to keep; the material list`
            + ' loads while you scroll and gets its markers as it does.');
    }

    if (!isObservingMaterial) isObservingMaterial = onMaterialChange(paint);
}
