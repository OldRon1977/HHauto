// resonance.ts -- which bonuses of an item count for the hero's class and the
// team theme, today and at the level cap.
//
// Nothing here measures itself. Every value is derived from the declared
// `resonance_bonuses` and the item's own `caracs`. There must be no
// before/after comparison: docs/reference/equipment-resonance.md records
// three measurement paths that all read 0.00% even for a level-20-vs-level-1
// swap.

import { MYTHIC_MAX_LEVEL } from "../../game/armor";
import type { ArmorCaracs, ArmorItem, ArmorResonance } from "../../game/armor";
import type { PlayerClass } from "../../game/types/FighterTypes";
import type { TeamTheme } from "../../mechanics/teamTheme";

// Raw stat curves of a mythic player item, measured on the live page. carac1..3
// are equal to each other, so the per-carac value is a third of the sum the
// doc records. Only mythics level; everything else is fixed at the value the
// game hands out.
const MYTHIC_CARAC_SUM_BASE = 6000;
const MYTHIC_CARAC_SUM_PER_LEVEL = 300;
const MYTHIC_ENDURANCE_BASE = 2000;
const MYTHIC_ENDURANCE_PER_LEVEL = 100;
const MYTHIC_CHANCE_BASE = 3000;
const MYTHIC_CHANCE_PER_LEVEL = 100;

// Resonance grows 0.1 percentage points per item level, doubled on the
// chance track.
const RESONANCE_PER_LEVEL = 0.1;
const RESONANCE_PER_LEVEL_CHANCE = 0.2;

/** How far a measured carac may drift from the mythic curve before the
 *  projection is treated as unreliable. Guards against a game rebalance
 *  silently turning "Possible Best" into nonsense. */
const PROJECTION_TOLERANCE = 0.05;

export function classMatches(item: ArmorItem, playerClass: PlayerClass): boolean {
    const res = item.classResonance;
    if (!res || res.identifier === null) return false;
    return String(res.identifier) === String(playerClass);
}

/** Is this item's theme axis active for the given team theme?
 *  `identifier: null` is Balanced, not "no theme". */
export function themeMatches(item: ArmorItem, theme: TeamTheme): boolean {
    const res = item.themeResonance;
    if (!res) return false;
    if (res.identifier === null) return theme === 'balanced';
    return res.identifier === theme;
}

function resonanceAtLevel(res: ArmorResonance, level: number): number {
    const perLevel = res.resonance === 'chance'
        ? RESONANCE_PER_LEVEL_CHANCE
        : RESONANCE_PER_LEVEL;
    return perLevel * level;
}

/** Percentage points this item contributes right now: the sum of whichever
 *  of its two axes currently match. */
export function activeResonance(
    item: ArmorItem,
    playerClass: PlayerClass,
    theme: TeamTheme,
): number {
    let total = 0;
    if (classMatches(item, playerClass)) total += item.classResonance!.bonus;
    if (themeMatches(item, theme)) total += item.themeResonance!.bonus;
    return total;
}

/** The same sum, but with both axes scaled to max level. Used by Possible
 *  Best, which ranks items by what they will be worth, not what they are. */
export function projectedResonance(
    item: ArmorItem,
    playerClass: PlayerClass,
    theme: TeamTheme,
): number {
    const level = isUpgradable(item) ? MYTHIC_MAX_LEVEL : item.level;
    let total = 0;
    if (classMatches(item, playerClass)) {
        total += resonanceAtLevel(item.classResonance!, level);
    }
    if (themeMatches(item, theme)) {
        total += resonanceAtLevel(item.themeResonance!, level);
    }
    return total;
}

/** Only mythics level up; every other rarity is handed out at a fixed value
 *  tied to the player level. */
function isUpgradable(item: ArmorItem): boolean {
    return item.rarity === 'mythic' && item.level < MYTHIC_MAX_LEVEL;
}

function isWithinTolerance(measured: number, expected: number): boolean {
    return Math.abs(measured - expected) / expected <= PROJECTION_TOLERANCE;
}

/**
 * Does the item carry the caracs a mythic of its level is known to have?
 *
 * "Possible Best" takes every mythic for equal at max level. If the game ever
 * rebalances the curve, that no longer holds, and the preview says so. Only
 * asked of mythics below max level: nothing else is projected.
 */
export function followsKnownCurve(item: ArmorItem): boolean {
    if (!isUpgradable(item)) return true;
    const { level, caracs } = item;
    return isWithinTolerance(caracs.carac1 + caracs.carac2 + caracs.carac3,
        MYTHIC_CARAC_SUM_BASE + MYTHIC_CARAC_SUM_PER_LEVEL * level)
        && isWithinTolerance(caracs.endurance, MYTHIC_ENDURANCE_BASE + MYTHIC_ENDURANCE_PER_LEVEL * level)
        && isWithinTolerance(caracs.chance, MYTHIC_CHANCE_BASE + MYTHIC_CHANCE_PER_LEVEL * level);
}

/** Sum of all five caracs. Reported as the cost of a swap, never used to
 *  rank -- see the head of decide.ts. */
export function caracSum(caracs: ArmorCaracs): number {
    return caracs.carac1 + caracs.carac2 + caracs.carac3
        + caracs.endurance + caracs.chance;
}
