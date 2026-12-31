// decide.ts -- which item belongs in each of the hero's six armor slots.
//
// Items are ranked by PRIORITY TIERS, not by a computed stat score. Two stat
// models were tried and both recommended trading mythics away for
// legendaries; a crawl of all 99 players in the league settled it: 582 of 594
// equipped slots are mythic, 576 of them at level 20, and every player in the
// top 25 wears 6/6 mythic. The four players holding legendaries sit at places
// 49, 60, 80 and 95. Any score that contradicts that is wrong, however well it
// is argued.
//
// A stat score cannot be made right here either: a mythic at level 20 pays out
// across all five caracs, and the theme resonance axis lands on defense or
// chance in all 582 measured cases -- the two axes no client-side measurement
// can weigh. The tiers encode what strong players actually do instead of
// pricing what cannot be priced.
//
// Mechanics, data model, endpoints and the measurement traps:
// docs/reference/equipment-resonance.md.

import { MYTHIC_MAX_LEVEL } from "../../game/armor";
import type { ArmorCaracs, ArmorItem } from "../../game/armor";
import type { PlayerClass } from "../../game/types/FighterTypes";
import type { TeamTheme } from "../../mechanics/teamTheme";
import { activeResonance, caracSum, classMatches, followsKnownCurve, projectedResonance, themeMatches } from "./resonance";

const GEAR_SLOTS = [1, 2, 3, 4, 5, 6] as const;

interface SlotPick {
    slot: number;
    /** The item the button wants to wear. null when the slot has no
     *  candidate at all. */
    chosen: ArmorItem | null;
    /** What is worn right now, for the cost report. */
    current: ArmorItem | null;
    /** false when `chosen` is already equipped -- no ajax call needed. */
    changed: boolean;
    /** Which tier the chosen item landed in. See `gearTier`. */
    tier: number;
    /** Raw carac points the swap costs or gains *today*, summed over all
     *  five stats. Reported, never ranked on -- ranking on this is what
     *  produced the mythic-for-legendary recommendation. "Possible Best" is
     *  expected to go negative; that is the gap the upgrade step closes. */
    caracDelta: number;
    /** Active resonance percentage points gained today. */
    resonanceDelta: number;
    /** Possible Best only: resonance percentage points once the chosen item
     *  is at max level. */
    projectedResonanceDelta?: number;
    /** Possible Best only: the chosen item's own caracs contradict the mythic
     *  curve, so what it will be at max level is not certain. */
    projectionUnreliable?: boolean;
}

export interface GearPlan {
    picks: SlotPick[];
    /** Slots that actually need an equip call. */
    changes: SlotPick[];
    /** Raw carac points the whole plan costs or gains today. */
    totalCaracDelta: number;
    totalResonanceDelta: number;
    /** Possible Best only: resonance once everything is at max level. */
    totalProjectedResonanceDelta?: number;
}

/** Which button is asking. "current" judges an item as it is today;
 *  "possible" judges it as it will be once levelled to the cap. */
export type GearMode = 'current' | 'possible';

/** The item's class carac -- the one the game tracks as
 *  `primary_carac_amount`. The other two are off-class and feed defense. */
function classCarac(caracs: ArmorCaracs, playerClass: PlayerClass): number {
    return playerClass === 1 ? caracs.carac1
        : playerClass === 2 ? caracs.carac2
        : caracs.carac3;
}

/** Total active resonance in percentage points, at the item's own level or
 *  projected to the cap. */
function resonancePoints(
    item: ArmorItem,
    playerClass: PlayerClass,
    theme: TeamTheme,
    projected: boolean,
): number {
    return projected
        ? projectedResonance(item, playerClass, theme)
        : activeResonance(item, playerClass, theme);
}

/**
 * The priority ladder. Lower is better.
 *
 *   1  mythic at cap, class AND theme match
 *   2  mythic at cap, class match
 *   3  mythic at cap, theme match
 *   4  mythic at cap, no match
 *   5  everything else -- ranked on stats, then resonance
 *
 * Tiers 1..4 need the item to be at MYTHIC_MAX_LEVEL, but what counts as
 * "at cap" depends on the button. "Possible Best" projects, so an unlevelled
 * mythic already qualifies: at level 20 every mythic of a slot has exactly
 * the same caracs (measured across 576 equipped slots, all
 * 4000/4000/4000/4000/5000), which is why that button needs no stat maths at
 * all. "Current Best" judges today, so an unlevelled mythic drops to tier 5
 * and competes on its real stats -- otherwise it would put a level-1 mythic
 * worth 11,500 carac points over a legendary worth ~18,600 and leave the
 * player weaker, which is the one thing that button promises not to do.
 *
 * Tier 5 also holds every legendary and epic. Those carry no resonance at
 * all: of the 12 legendary slots in the league, none had a class or theme
 * bonus.
 *
 * `theme` may be null, which means "no team theme is known" and not
 * "balanced" -- Balanced is a theme of its own. A null theme collapses the
 * scale to tiers 2 and 4, class match or nothing, which is all that can
 * honestly be said without it. Only Upgrade Gear passes null: it decides
 * the order in which worn mythics are fed, and a coarser order costs
 * nothing that a wrong one would. The two equip buttons must not, because
 * equipping on a guessed theme puts the wrong item on.
 */
export function gearTier(
    item: ArmorItem,
    playerClass: PlayerClass,
    theme: TeamTheme | null,
    mode: GearMode,
): number {
    if (item.rarity !== 'mythic') return 5;
    if (mode === 'current' && item.level < MYTHIC_MAX_LEVEL) return 5;
    const c = classMatches(item, playerClass);
    const t = theme !== null && themeMatches(item, theme);
    if (c && t) return 1;
    if (c) return 2;
    if (t) return 3;
    return 4;
}

/**
 * Ordering inside tier 5 only -- the fallback tier, which the league says is
 * rare (582 of 594 equipped slots were a level-20 mythic).
 *
 * The geometric mean over the four axes an item can feed: the class carac
 * (damage), the two off-class caracs (defense), endurance (ego) and chance
 * (crit). A plain sum ranks a legendary carrying 43,301 endurance and zero
 * of everything else above a balanced one, which is exactly the pick the
 * league contradicts; a geometric mean sends any item with a hole in it to
 * the bottom.
 *
 * This is a heuristic and not a measurement. The weights that would settle
 * the four axes against each other are not obtainable client-side, so
 * rather than invent them this only encodes "balanced beats one-sided".
 */
export function fallbackScore(caracs: ArmorCaracs, playerClass: PlayerClass): number {
    const offClass = caracSum(caracs)
        - classCarac(caracs, playerClass) - caracs.endurance - caracs.chance;
    const axes = [
        classCarac(caracs, playerClass),
        offClass,
        caracs.endurance,
        caracs.chance,
    ].map(v => Math.max(0, v));
    if (axes.some(v => v === 0)) return 0;
    return Math.exp(axes.reduce((s, v) => s + Math.log(v), 0) / axes.length);
}

function bySlot(items: ArmorItem[]): Map<number, ArmorItem[]> {
    const map = new Map<number, ArmorItem[]>();
    for (const slot of GEAR_SLOTS) map.set(slot, []);
    for (const item of items) {
        const bucket = map.get(item.slot);
        if (bucket) bucket.push(item);
    }
    return map;
}

/** Descending compare with a relative tolerance, so two items that are
 *  equal by construction (two mythics of the same slot and level) really do
 *  tie and let the resonance decide. The tolerance is relative because
 *  battle values run into the tens of billions. */
function cmp(a: number, b: number): number {
    const scale = Math.max(Math.abs(a), Math.abs(b), 1);
    if (Math.abs(a - b) / scale < 1e-9) return 0;
    return a < b ? 1 : -1; // descending
}

function buildPick(
    slot: number,
    chosen: ArmorItem | null,
    current: ArmorItem | null,
    playerClass: PlayerClass,
    theme: TeamTheme,
    mode: GearMode,
): SlotPick {
    const currentCaracs = current ? caracSum(current.caracs) : 0;
    const currentRes = current ? activeResonance(current, playerClass, theme) : 0;
    const pick: SlotPick = {
        slot,
        chosen,
        current,
        changed: chosen !== null && !chosen.equipped,
        tier: chosen ? gearTier(chosen, playerClass, theme, mode) : 0,
        caracDelta: chosen ? caracSum(chosen.caracs) - currentCaracs : 0,
        resonanceDelta: chosen ? activeResonance(chosen, playerClass, theme) - currentRes : 0,
    };
    if (mode === 'possible' && chosen) {
        pick.projectedResonanceDelta = projectedResonance(chosen, playerClass, theme)
            - (current ? projectedResonance(current, playerClass, theme) : 0);
        pick.projectionUnreliable = !followsKnownCurve(chosen);
    }
    return pick;
}

/** Rank candidates for one slot: tier first, then -- inside a tier -- the
 *  stats where they can still differ, then the size of the resonance.
 *
 *  The resonance tiebreak is not cosmetic: at level 20 the class axis is
 *  always worth 2pp, while the theme axis pays 4pp when it lands on chance
 *  and 2pp when it lands on defense (279 vs 297 of the 576 measured slots).
 *  Two tier-1 items can therefore be worth 6pp or 4pp. */
function rankForSlot(
    candidates: ArmorItem[],
    playerClass: PlayerClass,
    theme: TeamTheme,
    mode: GearMode,
): ArmorItem[] {
    const projected = mode === 'possible';
    return [...candidates].sort((a, b) => {
        const tier = gearTier(a, playerClass, theme, mode) - gearTier(b, playerClass, theme, mode);
        if (tier !== 0) return tier;
        // Inside tiers 1..4 every item has identical caracs, so this only
        // ever separates tier-5 items.
        const stats = cmp(
            fallbackScore(a.caracs, playerClass),
            fallbackScore(b.caracs, playerClass),
        );
        if (stats !== 0) return stats;
        return cmp(
            resonancePoints(a, playerClass, theme, projected),
            resonancePoints(b, playerClass, theme, projected),
        );
    });
}

function plan(
    items: ArmorItem[],
    playerClass: PlayerClass,
    theme: TeamTheme,
    mode: GearMode,
): GearPlan {
    const picks: SlotPick[] = [];
    for (const [slot, candidates] of bySlot(items)) {
        const current = candidates.find(i => i.equipped) ?? null;
        const ranked = rankForSlot(candidates, playerClass, theme, mode);
        picks.push(buildPick(slot, ranked[0] ?? null, current, playerClass, theme, mode));
    }
    const changes = picks.filter(p => p.changed);
    const out: GearPlan = {
        picks,
        changes,
        totalCaracDelta: changes.reduce((s, p) => s + p.caracDelta, 0),
        totalResonanceDelta: changes.reduce((s, p) => s + p.resonanceDelta, 0),
    };
    if (mode === 'possible') {
        out.totalProjectedResonanceDelta = changes.reduce(
            (s, p) => s + (p.projectedResonanceDelta ?? 0), 0);
    }
    return out;
}

/**
 * "Current Best Gear": per slot the best item the player owns *today*.
 *
 * Never leaves a slot empty and never makes the player weaker: an
 * unlevelled mythic is judged on its real stats, so it cannot displace a
 * stronger legendary just for being mythic.
 */
export function planCurrentBest(
    items: ArmorItem[],
    playerClass: PlayerClass,
    theme: TeamTheme,
): GearPlan {
    return plan(items, playerClass, theme, 'current');
}

/**
 * "Possible Best Gear": per slot the item that will be strongest once it is
 * levelled to the cap.
 *
 * Only the tier matters here. Every mythic reaches the same caracs at level
 * 20, so the choice is purely which resonances it carries -- no projection
 * arithmetic, no stat comparison. It deliberately equips items that are
 * weaker today, the same way the team selection's "possibly best" rubrics
 * field a level-1 girl; `caracDelta` says by how much, per slot and in total.
 */
export function planPossibleBest(
    items: ArmorItem[],
    playerClass: PlayerClass,
    theme: TeamTheme,
): GearPlan {
    return plan(items, playerClass, theme, 'possible');
}
