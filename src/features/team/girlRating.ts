// girlRating.ts -- Pure scoring helpers for the team builder.
//
// Public surface:
//   - Scoring:  sumCaracs, sumTeamCaracs, SAME_SCORE
//   - Filters:  filterEligible (Mythic + Legendary 5*)
//   - Tier-3 :  tier3Category, traitValue, tier3Trait
//   - Tier-5 :  leaderPriority
//   - Element:  elementPower
//
// The rules these helpers encode -- rarity filter, Tier-3 trait chain, Tier-5
// leader priority, element coefficients -- are written out in the CHANGELOG.
//
// Depends on: teamGirl.ts (types)
// Used by: skillModel.ts, teamCandidates.ts, teamModel.ts, teamSwaps.ts,
//   gearTieBreak.ts, pageModel.ts, rubricPool.ts, rubricTeams.ts,
//   rubricScore.ts, calculateRubric.ts, breakdownText.ts, rubricText.ts,
//   whyNotText.ts

import type { ElementType } from "../../game/types/FighterTypes";
import type { GirlData, TraitCategory } from "./teamGirl";

/**
 * Relative difference below which two scores -- or two girls' stat sums --
 * count as equal. Reading a girl's stats back from her caracs leaves float
 * noise: measured on a live account, two girls the game shows with the same
 * stats (24,828) differed by 0.006 (2.4e-7), and their teams by 5.4e-8 in
 * effective power. One stat point is about 4e-5 of a girl's sum and 5e-6 of
 * a team's, so a real difference stays above this bound. With the former
 * 1e-9 the noise counted as better: the popup proposed one of the two girls
 * over the other, and the gear tie-break did not see them as equal.
 */
export const SAME_SCORE = 1e-6;

// Tier-5 mapping. The priority controls the leader pick (Shield > Stun > Execute > Reflect).
const ELEMENT_TO_LEADER_PRIORITY: Record<ElementType, number> = {
    light:    4, // Shield
    stone:    4, // Shield
    sun:      3, // Stun
    darkness: 3, // Stun
    fire:     2, // Execute
    water:    2, // Execute
    psychic:  1, // Reflect
    nature:   1, // Reflect
};

// Element -> Tier-3 trait category. Pairs share a category.
const ELEMENT_TO_TIER3_CATEGORY: Record<ElementType, TraitCategory> = {
    darkness: 'eyeColor',
    fire:     'eyeColor',
    light:    'hairColor',
    nature:   'hairColor',
    stone:    'zodiac',
    psychic:  'zodiac',
    water:    'position',
    sun:      'position',
};

// Per-element power coefficient (empirical strength table).
// Used as a tiebreaker in the leader rule (key 7), in the sub-group ordering
// and score comparison of the positions 2-7 rule, and in step 2 of the cluster
// choice rule when no trait category resolves.
// The names are the game's (element_data.flavor). The table the values come
// from named the elements in French and gave 1.025 to "Soumise", which is
// `light`. Whether 1.025 belongs to `light` or to `psychic` is open.
const ELEMENT_POWER_COEFF: Record<ElementType, number> = {
    darkness: 1.20,   // Dominatrix
    fire:     1.12,   // Eccentric
    stone:    1.12,   // Physical
    nature:   1.10,   // Exhibitionist
    water:    1.08,   // Sensual
    psychic:  1.025,  // Voyeur
    light:    1.00,   // Submissive
    sun:      1.00,   // Playful
};

/**
 * Sum of all three carac fields. Game-authoritative: the caracs
 * sub-object already includes blessings AND the girl's equipment
 * (measured, see docs/reference/data-sources-team.md). A girl
 * therefore ranks partly on who currently wears the good gear, which is
 * why a team should be built after "Unequip All". Falls back to
 * carac1/2/3 when caracs is absent.
 */
export function sumCaracs(girl: GirlData): number {
    const src = girl.caracs ?? { carac1: girl.carac1, carac2: girl.carac2, carac3: girl.carac3 };
    return (Number(src.carac1) || 0)
         + (Number(src.carac2) || 0)
         + (Number(src.carac3) || 0);
}

/** Sum of carac1..3 over the girls. */
export function sumTeamCaracs(girls: GirlData[]): number {
    return girls.reduce((sum, g) => sum + sumCaracs(g), 0);
}

/**
 * Spec eligible-pool filter: Mythic + Legendary 5*.
 *
 * Cross-class girls are kept; the leader rule does not consider player
 * class as a tiebreaker.
 */
export function filterEligible(girls: GirlData[]): GirlData[] {
    return girls.filter(g => {
        if (g.rarity === 'mythic') return true;
        if (g.rarity === 'legendary') return (g.nb_grades || 0) >= 5;
        return false;
    });
}

/** Priority of the girl element's Tier-5 skill in the leader pick. */
export function leaderPriority(element: ElementType): number {
    return ELEMENT_TO_LEADER_PRIORITY[element];
}

export function tier3Category(element: ElementType): TraitCategory {
    return ELEMENT_TO_TIER3_CATEGORY[element];
}

/** The girl's value in a trait category. Returns undefined when the field is missing. */
export function traitValue(girl: GirlData, category: TraitCategory): string | undefined {
    switch (category) {
        case 'eyeColor':  return girl.eyeColor;
        case 'hairColor': return girl.hairColor;
        case 'zodiac':    return girl.zodiac;
        case 'position':  return girl.position;
    }
}

/**
 * Trait value for a girl based on her element-pair Tier-3 category.
 * Returns undefined when the field is missing.
 */
export function tier3Trait(girl: GirlData): string | undefined {
    return traitValue(girl, tier3Category(girl.element));
}

/**
 * Per-element power coefficient. Tiebreaker in the leader pick (key 7),
 * in the sub-group ordering and score comparison of the positions 2-7 rule,
 * and in step 2 of the cluster choice rule when no trait category resolves.
 */
export function elementPower(element: ElementType): number {
    return ELEMENT_POWER_COEFF[element] ?? 1.0;
}
