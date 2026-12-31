// upgrade.ts -- which worn mythics are worth levelling, and when to stop: for
// "Upgrade Gear" (the hero's items) and "Level-up gear" (the team girls').
//
// Both run on the same game page code, so they share the stop rule. The
// girls' page states its material table client-side (material_costs_map,
// materials_per_rarity), but it ships the same Auto Select, so the girl run
// leaves the picking to the game as well.
//
// The deliberate non-decision in here: this file does not compute how much
// material a level costs, and does not pick the material. Both are left to
// the game.
//
// Measured on the upgrade page: material is counted by weight,
// not by piece -- seven epics covered a stated requirement of 20 -- and the
// cost curve is not derivable (20 for level 1->2, 23 for 2->3, but 1555 in
// total from level 1, which no arithmetic series through those two points
// produces). Guessing it would either waste material or send calls the
// server rejects. The upgrade page states the requirement outright and ships
// an "Auto Select" that fills the material slots by the game's own rules, so
// the automation reads that number (game/gearUpgradePage.ts) and presses that
// button instead of re-deriving either.

import { MYTHIC_MAX_LEVEL } from "../../game/armor";
import type { ArmorItem } from "../../game/armor";
import { GIRL_GEAR_MAX_LEVEL } from "../../game/gearUpgradePage";
import type { PlayerClass } from "../../game/types/FighterTypes";
import type { TeamTheme } from "../../mechanics/teamTheme";
import { gearTier } from "./decide";

export interface UpgradeTarget {
    id_member_armor: number;
    name: string;
    slot: number;
    level: number;
    /** Priority tier of the item, so the log can say why it is worth the
     *  material. */
    tier: number;
}

/** One worn piece of girl equipment, as `availableGirls[].armor` and
 *  `teams_data[].girls[].armor` carry it. */
export interface RawGirlArmor {
    // The game sends some of these as strings; everything reading them
    // goes through Number().
    id_girl_armor_equipped?: number | string;
    slot_index: number | string;
    level: number | string;
    rarity: string;
    skin?: { name?: string };
}

export interface GirlUpgradeTarget {
    id: number;
    girlId: number;
    /** Team position, 0 = leader. */
    position: number;
    slot: number;
    level: number;
    name: string;
}

/**
 * The team's worn mythics below level 10, in the order they get the
 * material.
 *
 * Girls in team order, the leader first -- the player's decision: when the
 * material runs out, the front of the team is what got it. Within one girl
 * the highest level first, because it reaches the cap on the least material,
 * then by slot.
 *
 * Only mythics, although the game offers the upgrade page for every rarity:
 * that too is the player's decision, not a limit of the game.
 */
export function pickGirlUpgradeTargets(
    girls: { id_girl: number; armor: RawGirlArmor[] }[],
): GirlUpgradeTarget[] {
    const out: GirlUpgradeTarget[] = [];
    girls.forEach((girl, position) => {
        const own = (girl.armor ?? [])
            .filter(a => a.rarity === 'mythic' && Number(a.level) < GIRL_GEAR_MAX_LEVEL)
            .map(a => ({
                id: Number(a.id_girl_armor_equipped),
                girlId: Number(girl.id_girl),
                position,
                slot: Number(a.slot_index),
                level: Number(a.level),
                name: a.skin?.name ?? '',
            }))
            .sort((a, b) => b.level - a.level || a.slot - b.slot);
        out.push(...own);
    });
    return out;
}

/**
 * The worn items worth spending material on: mythics that are not yet at
 * the cap.
 *
 * Only equipped items qualify. Levelling a mythic that is not being worn
 * buys nothing today, and "Possible Best Gear" exists precisely to put the
 * right ones on first -- the intended order is equip, then upgrade.
 *
 * Ordered by priority tier so the material goes into the slot that gains
 * the most from it: a mythic matching class and theme grows both bonuses,
 * one matching nothing grows nothing that counts.
 *
 * `theme` may be null. What gets upgraded does not depend on it -- the
 * filter is "worn, mythic, below the cap", and the player wears what the
 * player wears. The theme only sharpens the order, so without one the list
 * is ordered by class match and slot and the work still happens. Refusing
 * to run would withhold the whole feature over a detail of sorting.
 */
export function pickUpgradeTargets(
    items: ArmorItem[],
    playerClass: PlayerClass,
    theme: TeamTheme | null,
): UpgradeTarget[] {
    return items
        .filter(i => i.equipped && i.rarity === 'mythic' && i.level < MYTHIC_MAX_LEVEL)
        .map(i => ({
            id_member_armor: i.id_member_armor,
            name: i.name,
            slot: i.slot,
            level: i.level,
            // 'possible' so an unlevelled mythic is judged by the resonance
            // it will have, which is the whole point of upgrading it.
            tier: gearTier(i, playerClass, theme, 'possible'),
        }))
        .sort((a, b) => a.tier - b.tier || a.slot - b.slot);
}

/** Why pickUpgradeTargets came back empty. The three cases need three
 *  different sentences, and only one of them is "you are done". */
type NoUpgradeReason =
    /** No mythic anywhere -- not worn, not in the inventory. */
    | 'no-mythic-owned'
    /** Mythics owned, but none of them equipped. */
    | 'none-equipped'
    /** Every worn mythic sits at the cap. */
    | 'all-at-cap';

export interface NoUpgradeSummary {
    reason: NoUpgradeReason;
    /** Mythics in the inventory, i.e. owned but not worn. */
    inInventory: number;
    /** Worn mythics, all of them at the cap when the reason says so. */
    wornMythics: number;
}

/**
 * Read a target list pickUpgradeTargets came back empty on.
 *
 * Only meaningful for such a list: a worn mythic can then only be one that
 * already sits at the cap, which is what makes the three reasons exhaustive.
 *
 * One sentence for all three would tell an account wearing no mythic at all
 * something false about items that do not exist, and hide the one thing worth
 * knowing: whether the player owns mythics and only needs to put them on, or
 * owns none yet.
 *
 * Measured on an account wearing six legendary and epic pieces:
 * /mythic-equipment-upgrade.html bounces straight back to /shop.html for a
 * worn legendary, under either query parameter, and leaves `item_to_upgrade`
 * unset. Only mythics level; nothing here can offer to level the rest.
 */
export function summariseNoTargets(items: ArmorItem[]): NoUpgradeSummary {
    let wornMythics = 0;
    let inInventory = 0;
    for (const i of items) {
        if (i.rarity !== 'mythic') continue;
        if (i.equipped) wornMythics++;
        else inInventory++;
    }
    if (wornMythics > 0) return { reason: 'all-at-cap', inInventory, wornMythics };
    if (inInventory > 0) return { reason: 'none-equipped', inInventory, wornMythics };
    return { reason: 'no-mythic-owned', inInventory, wornMythics };
}

/**
 * Items the game may consume. Mythics are never material -- no exception for
 * duplicates or for a theme match on the wrong class.
 *
 * Nothing here is passed to the game; the count only tells the player how
 * much stock stands behind the plan. The actual picking is Auto Select's.
 */
export function countMaterialStock(items: ArmorItem[]): { legendary: number; epic: number; other: number } {
    const out = { legendary: 0, epic: 0, other: 0 };
    for (const i of items) {
        if (i.equipped || i.rarity === 'mythic') continue;
        if (i.rarity === 'legendary') out.legendary++;
        else if (i.rarity === 'epic') out.epic++;
        else out.other++;
    }
    return out;
}

export type UpgradeStop =
    | { go: true }
    | { go: false; reason: string; done: boolean };

/**
 * Whether to press Level-up once more.
 *
 * `levelUpEnabled` is the game's own verdict: the button only lights up once
 * Auto Select has managed to cover the requirement, so a disabled button
 * after Auto Select means the stock is spent. That is the signal this stops
 * on -- not an estimate of remaining material.
 *
 * There is deliberately no per-run cap: the caller passes
 * `startLevel + performed` as the current level, so the level rises with every
 * pass and the max-level check below ends the loop after at most maxLevel - 1
 * passes, the whole range the game allows. A cap on top of that would read
 * like a safeguard without ever firing.
 *
 * `money` is optional: the player page has no money floor, "Level-up gear"
 * on the team page does. With it, a level whose price (the Level-up button's
 * `cost` attribute) would take the money below `moneyToKeep` is not bought.
 */
export function decideNextLevelUp(state: {
    currentLevel: number;
    levelUpEnabled: boolean;
    maxLevel?: number;
    money?: { available: number; cost: number; keep: number };
}): UpgradeStop {
    if (state.currentLevel >= (state.maxLevel ?? MYTHIC_MAX_LEVEL)) {
        return { go: false, reason: 'item is at max level', done: true };
    }
    if (!state.levelUpEnabled) {
        return { go: false, reason: 'not enough material left for another level', done: false };
    }
    if (state.money && state.money.available - state.money.cost < state.money.keep) {
        return { go: false, reason: `the next level costs ${state.money.cost} and would take the money below`
            + ` ${state.money.keep}`, done: false };
    }
    return { go: true };
}
