// gearUpgradePage.ts -- the two pages that level a mythic: one for the hero's
// items, one for the girls'. Addresses, level caps, the printed requirement, the
// material list and the buttons.

import { safeJsonParse } from "../core/json";
import { logHHAuto } from "../core/log/log";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { MYTHIC_MAX_LEVEL } from "./armor";
import { addNutakuSession } from "./PageNavigationService";
import { readItemToUpgrade } from "./pageData";

/** The upgrade flow lives on its own page. Which query parameter it wants
 *  depends on where the item sits (measured):
 *
 *    inventory item : ?id_member_item=<id_member_armor>
 *    worn item      : ?id_member_item_equipped=<id_member_armor_equipped>
 *
 *  The two id spaces overlap (measured), so an id alone does not tell where
 *  the item sits. An equipped id under the inventory parameter does not fail
 *  loudly -- the page just bounces back to the market and the run looks like
 *  it did nothing. Upgrade Gear only ever targets worn items, so it always
 *  uses the second form. */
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

/** What differs between the two pages; the game's code behind them is the same. */
export interface UpgradePage {
    maxLevel: number;
    url: (itemId: number) => string;
    /** The item the page is raising; NaN when the page does not say. */
    readItemId: () => number;
}

export const HERO_UPGRADE_PAGE: UpgradePage = {
    maxLevel: MYTHIC_MAX_LEVEL,
    url: (itemId) => upgradePageUrl({ id_member_armor: itemId }),
    // A worn item reports its id under id_member_armor_equipped, and the
    // game sends it back as a string.
    readItemId: () => Number(readItemToUpgrade()?.id_member_armor_equipped
        ?? readItemToUpgrade()?.id_member_armor),
};

export const GIRL_UPGRADE_PAGE: UpgradePage = {
    maxLevel: GIRL_GEAR_MAX_LEVEL,
    url: girlUpgradePageUrl,
    readItemId: () => Number(readItemToUpgrade()?.id_girl_armor_equipped),
};

/** The upgrade page open now, or null elsewhere. Matched on the path:
 *  /mythic-equipment-upgrade.html carries no `page` attribute, so getPage()
 *  cannot identify it. */
export function findOpenUpgradePage(): UpgradePage | null {
    const path = window.location.pathname;
    if (path.includes(UPGRADE_PATH)) return HERO_UPGRADE_PAGE;
    if (path.includes(GIRL_UPGRADE_PATH)) return GIRL_UPGRADE_PAGE;
    return null;
}

/**
 * Leaves for the item's upgrade page.
 *
 * Switching the loop off first is not optional. It issues its own navigations
 * (the market refresh alone sends you back to shop.html), and a bare
 * `location.href` assignment loses that race: the browser ended up back on the
 * market with nothing done. gotoPage() switches it off for the same reason.
 */
export function openUpgradePage(page: UpgradePage, itemId: number): void {
    const target = addNutakuSession(page.url(itemId));
    autoLoopEnabled.write(false);
    logHHAuto('Gear: navigating to ' + target);
    window.location.href = target;
}

/** The item's level when the page was loaded. It does NOT move as levels are
 *  bought -- measured: it still read 1 after nineteen successful level-ups. */
export function readLevelAtLoad(): number | undefined {
    return readItemToUpgrade()?.level;
}

/** Has the game pick the material for the next level, out of the pieces
 *  rendered so far. */
export function clickAutoSelect(): void {
    $('#auto-select').trigger('click');
}

/** The game's own verdict on whether the picked material covers the next
 *  level. Read fresh every time: Auto Select and a scroll both change it. */
export function isLevelUpEnabled(): boolean {
    const button = document.getElementById('level-up') as HTMLButtonElement | null;
    return button !== null && !button.disabled;
}

export function readLevelUpCost(): number {
    return Number($('#level-up').attr('cost')) || 0;
}

export function clickLevelUp(): void {
    $('#level-up').trigger('click');
}

/**
 * Scrolls the material list to its end, which makes the game load more of it.
 *
 * Anchored on the list and walked upwards rather than named by a fixed
 * selector: whether the overflow sits on `.items-container` itself or on an
 * ancestor is the page's business, and the window is included because a list
 * that fills the document scrolls with it.
 */
export function scrollMaterialToEnd(): void {
    let element = document.querySelector<HTMLElement>('.items-container');
    while (element !== null) {
        if (element.scrollHeight > element.clientHeight + 20
            && ['auto', 'scroll'].includes(getComputedStyle(element).overflowY)) {
            element.scrollTop = element.scrollHeight;
        }
        element = element.parentElement;
    }
    window.scrollTo(0, document.scrollingElement?.scrollHeight ?? 0);
}

/** How many material pieces are rendered so far. This is the number Auto
 *  Select works from, not the number the account owns. */
export function countMaterialSlots(): number {
    return document.querySelectorAll('.slot[data-d]').length;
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
