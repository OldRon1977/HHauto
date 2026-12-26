// gear.ts -- puts the best piece of the inventory on in each slot of the girl
// whose page is open, by the clicks a player would make.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import {
    countInventoryPieces, findGearSlots, findInventoryPiece, findInventoryScrollers, isEquipButtonDisabled,
    readInventoryPieces, readWornPiece, revealEquipButton, scrollToEnd, scrollToTop,
} from "../../game/girlPage";
import type { ShownGear } from "../../game/girlPage";
import type { KKHaremGirl } from "../../game/types/KKHaremGirl";
import { findBestItem, isBetter, scoreItem } from "../../mechanics/girlItemScore";

const MAX_EQUIP_ATTEMPTS = 3;
const MAX_SCROLL_PASSES = 20;
/** One pass without a new piece can be a slow answer, not the end (#1573). */
const IDLE_PASSES_AT_END = 3;

/** On the gear view of the girl's page. */
export async function equipBestGear(girl: KKHaremGirl): Promise<void> {
    const slots = findGearSlots();
    logHHAuto(`Optimize equipment: checking ${slots.length} slots for ${girl.name}`);
    for (const [index, slot] of slots.entries()) await fillSlot(slot, index, girl);
    logHHAuto('Equipment optimization complete');
}

async function fillSlot(slot: HTMLElement, index: number, girl: KKHaremGirl): Promise<void> {
    $(slot).trigger('click');
    // The game asks for the inventory of the slot.
    await sleep(randomInterval(500, 700));
    await loadInventory();

    const worn = readWornPiece(slot);
    const slotIndex = worn?.slot_index ?? (index + 1);
    const candidates = readInventoryPieces().filter(({ piece }) => Number(piece.slot_index) === Number(slotIndex));
    logHHAuto(`Slot ${index}: ${candidates.length} candidates, equipped=${worn ? describe(worn) : 'none'}`);

    const best = findBestItem(candidates.map(({ piece }) => piece), girl);
    const chosen = candidates.find(({ piece }) => piece === best);
    if (!chosen) {
        logHHAuto(`Slot ${index}: no inventory items for slot_index=${slotIndex}, skipping`);
        return;
    }
    if (!isBetter(chosen.piece, worn, girl)) {
        logHHAuto(`Slot ${index}: current item is optimal (${worn ? `${describe(worn)}, score=${scoreItem(worn, girl).caracSum}` : 'none'})`);
        return;
    }

    const { caracSum, resonanceMatches } = scoreItem(chosen.piece, girl);
    logHHAuto(`Slot ${index}: replacing with better item (${describe(chosen.piece)}, score=${caracSum}, resonance=${resonanceMatches})`);
    if (!await equipPiece(slot, index, chosen)) {
        logHHAuto(`Slot ${index}: equip failed after ${MAX_EQUIP_ATTEMPTS} attempts, skipping`);
    }
}

function describe(piece: ShownGear): string {
    return `L${piece.level} ${piece.rarity}`;
}

/** The game renders the inventory only while it is scrolled. */
async function loadInventory(): Promise<void> {
    const scrollers = findInventoryScrollers();
    let count = countInventoryPieces();
    logHHAuto(`Inventory of the slot: ${scrollers.length} scrollable elements, ${count} pieces at first`);

    let idlePasses = 0;
    for (let pass = 0; pass < MAX_SCROLL_PASSES && idlePasses < IDLE_PASSES_AT_END; pass++) {
        scrollToEnd(scrollers);
        await sleep(randomInterval(500, 800));
        const newCount = countInventoryPieces();
        idlePasses = newCount === count ? idlePasses + 1 : 0;
        count = newCount;
    }
    scrollToTop(scrollers);
}

/** What tells whether the slot holds another piece than before. */
function identify(piece: ShownGear | null): number | string | null {
    return piece ? (piece.id_item ?? piece.id_equipement ?? JSON.stringify(piece)) : null;
}

async function equipPiece(slot: HTMLElement, index: number, chosen: { element: HTMLElement, piece: ShownGear }): Promise<boolean> {
    const wornBefore = identify(readWornPiece(slot));
    let { element } = chosen;
    for (let attempt = 1; attempt <= MAX_EQUIP_ATTEMPTS; attempt++) {
        const attemptText = `(attempt ${attempt}/${MAX_EQUIP_ATTEMPTS})`;
        await bringIntoView(element);
        // Scrolling can make the game draw the list anew (#1573).
        if (!element.isConnected) {
            const id = chosen.piece.id_girl_armor;
            if (id == null) {
                logHHAuto(`Slot ${index}: detached and no id_girl_armor to re-query, aborting attempts`);
                return false;
            }
            const redrawn = findInventoryPiece(id);
            if (!redrawn) {
                logHHAuto(`Slot ${index}: no connected candidate after re-query, aborting attempts`);
                return false;
            }
            logHHAuto(`Slot ${index}: item was detached, re-queried fresh node`);
            element = redrawn;
            await bringIntoView(element);
        }

        element.click();
        await sleep(randomInterval(500, 700));
        if (await pressEquip()) logHHAuto(`Slot ${index}: equip button clicked ${attemptText}`);
        else logHHAuto(`Slot ${index}: equip button not found ${attemptText}`);

        await sleep(randomInterval(100, 200));
        const wornNow = readWornPiece(slot);
        if (identify(wornNow) !== wornBefore) {
            logHHAuto(`Slot ${index}: equip verified (${wornNow ? describe(wornNow) : 'none'})`);
            return true;
        }
        logHHAuto(`Slot ${index}: equip NOT verified, previous item still equipped ${attemptText}`);
        if (attempt < MAX_EQUIP_ATTEMPTS) await sleep(randomInterval(200, 300));
    }
    return false;
}

async function bringIntoView(element: HTMLElement): Promise<void> {
    // jsdom has no scrollIntoView.
    if (typeof element.scrollIntoView !== 'function') return;
    element.scrollIntoView({ block: 'center' });
    await sleep(randomInterval(50, 100));
}

/** False when the page has no button. One that stays disabled is clicked all the same. */
async function pressEquip(): Promise<boolean> {
    let button = revealEquipButton();
    for (let wait = 0; wait < 5 && button && isEquipButtonDisabled(button); wait++) {
        await sleep(100);
        button = revealEquipButton();
    }
    if (!button) return false;
    button.click();
    await sleep(randomInterval(500, 700));
    return true;
}
