// gearUpgradePage.ts -- the two pages that level a mythic: one for the hero's
// items, one for the girls'. Addresses, level caps, the printed requirement and
// the material list.

import { safeJsonParse } from "../core/json";
import { MYTHIC_MAX_LEVEL } from "./armor";

/** The upgrade flow lives on its own page. Which query parameter it wants
 *  depends on where the item sits (measured):
 *
 *    inventory item : ?id_member_item=<id_member_armor>
 *    worn item      : ?id_member_item_equipped=<id_member_armor_equipped>
 *
 *  The two id spaces are disjoint, so passing an equipped id under the
 *  inventory parameter does not fail loudly -- the page just bounces back to
 *  the market and the run looks like it did nothing. Upgrade Gear only ever
 *  targets worn items, so it always uses the second form. */
export const UPGRADE_PATH = '/mythic-equipment-upgrade.html';

export function upgradePageUrl(target: { id_member_armor: number }): string {
    return `${UPGRADE_PATH}?id_member_item_equipped=${target.id_member_armor}`;
}

/** The girls' upgrade page. Same game bundle as the player one
 *  (mythic_equipment.js); it tells the two apart by this query parameter.
 *  A worn girl item keeps its id_girl_armor_equipped across level-ups
 *  (measured: `next_level_item` carries the same id). */
export const GIRL_UPGRADE_PATH = '/girl-equipment-upgrade.html';

/** `upgradeable_item_max_level` on the girls' page (measured), where the
 *  player page has MYTHIC_MAX_LEVEL. */
export const GIRL_GEAR_MAX_LEVEL = 10;

export function girlUpgradePageUrl(idGirlArmorEquipped: number): string {
    return `${GIRL_UPGRADE_PATH}?id_girl_armor_equipped=${idGirlArmorEquipped}`;
}

/** The material pieces rendered so far, with the game's item object of each;
 *  null where it cannot be read. */
export function readMaterialSlots(): { slot: HTMLElement; item: unknown }[] {
    return Array.from(document.querySelectorAll<HTMLElement>('.slot[data-d]'), (slot) => (
        { slot, item: safeJsonParse<unknown>(slot.dataset.d ?? '', null) }
    ));
}

/**
 * Calls back whenever the material list changes; false while the list is not
 * there. The list loads lazily while scrolling (measured: 100 slots on arrival,
 * 299 after scrolling to the end), so one reading does not cover it.
 */
export function onMaterialChange(callback: () => void): boolean {
    const list = document.querySelector('.items-container');
    if (list === null) return false;
    new MutationObserver(() => { callback(); }).observe(list, { childList: true, subtree: true });
    return true;
}

/** The "Until lvl.N: X" lines the upgrade page prints. Both numbers come
 *  from the game; nothing here recomputes them. */
export interface UpgradeRequirement {
    /** Material needed for the next single level. */
    toNextLevel: number | null;
    /** Material needed to reach the cap from here. */
    toMaxLevel: number | null;
}

export function parseRequirement(pageText: string, maxLevel: number = MYTHIC_MAX_LEVEL): UpgradeRequirement {
    const out: UpgradeRequirement = { toNextLevel: null, toMaxLevel: null };
    // "Until lvl.3: 23" / "Until lvl.20: 1,535"
    const re = /Until\s+lvl\.(\d+):\s*([\d.,]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(pageText)) !== null) {
        const level = Number(m[1]);
        const amount = Number(m[2].replace(/[.,]/g, ''));
        if (!Number.isFinite(amount)) continue;
        // One level below the cap the page prints the same line twice --
        // "Until lvl.20: 204" is both the next level and the last one. So the
        // first match is always the next level, and the cap line is whichever
        // one names the cap; one level below it that is the same number.
        if (out.toNextLevel === null) out.toNextLevel = amount;
        if (level >= maxLevel) out.toMaxLevel = amount;
    }
    return out;
}
