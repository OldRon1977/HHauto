// TeamScoringService.ts -- Pure scoring helpers for the Spec-driven team builder.
//
// Public surface:
//   - Types:    ElementType, RarityType, TraitCategory, GirlData, Tier5Skill
//   - Scoring:  caracsSum
//   - Filters:  filterEligible (Mythic + Legendary 5*)
//   - Tier-3 :  getTier3Category, getTraitValue
//   - Tier-5 :  getTier5Skill
//   - Element:  getElementPowerCoeff
//
// The rules these helpers encode -- rarity filter, Tier-3 trait chain, Tier-5
// leader priority, element coefficients -- are written out in the CHANGELOG.

import type { ElementType } from "../game/types/FighterTypes";

export type { ElementType };
export type RarityType =
    | 'starting' | 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type TraitCategory = 'eyeColor' | 'hairColor' | 'zodiac' | 'position';

export interface Tier5Skill {
    id: number;       // 11=Stun, 12=Shield, 13=Reflect, 14=Execute
    name: string;
    priority: number; // Shield=4, Stun=3, Execute=2, Reflect=1
}

export interface GirlData {
    id_girl: number;
    name: string;
    carac1: number;
    carac2: number;
    carac3: number;
    level: number;
    class?: number;            // 1=HC, 2=Charm, 3=KH (when missing: cross-class neutral)
    element: ElementType;
    rarity: RarityType;
    graded: number;            // grades currently applied
    nb_grades: number;         // total grades available for the rarity
    awakening_level?: number;  // 0..10 (informational, already in caracs)
    skill_tiers_info?: any;
    caracs?: { carac1: number; carac2: number; carac3: number };
    // Tier-3 trait fields
    zodiac?: string;
    hairColor?: string;
    eyeColor?: string;
    position?: string;
    // Blessing data (game API). The team builder reads it via features/team/blessings.ts.
    blessingBonuses?: any;
    // Per-context blessed flags, mapped from the game fields
    // can_be_blessed (league / pvp_v3) and can_be_blessed_pvp4
    // (labyrinth / pvp_v4 incl. the weekly Role blessing).
    can_be_blessed_league?: boolean;
    can_be_blessed_labyrinth?: boolean;
}

// Tier-5 mapping. Priority controls the leader pick (Shield > Stun > Execute > Reflect).
const ELEMENT_TO_TIER5: Record<ElementType, Tier5Skill> = {
    light:    { id: 12, name: 'Shield',  priority: 4 },
    stone:    { id: 12, name: 'Shield',  priority: 4 },
    sun:      { id: 11, name: 'Stun',    priority: 3 },
    darkness: { id: 11, name: 'Stun',    priority: 3 },
    fire:     { id: 14, name: 'Execute', priority: 2 },
    water:    { id: 14, name: 'Execute', priority: 2 },
    psychic:  { id: 13, name: 'Reflect', priority: 1 },
    nature:   { id: 13, name: 'Reflect', priority: 1 },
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
// Used as a tiebreaker in the leader rule (key 7), in Pos-2-7-Regel
// sub-group ordering and score comparison, and in Cluster-Wahl-Regel
// step 2 when no trait category resolves.
const ELEMENT_POWER_COEFF: Record<ElementType, number> = {
    darkness: 1.20,   // Dominatrice
    fire:     1.12,   // Excentrique
    stone:    1.12,   // Physique
    nature:   1.10,   // Exhibitionniste
    water:    1.08,   // Sensuelle
    psychic:  1.025,  // Soumise
    light:    1.00,   // Voyeuse
    sun:      1.00,   // Joueuse
};

export class TeamScoringService {

    /**
     * Sum of all three carac fields. Game-authoritative: the caracs
     * sub-object already includes blessings AND the girl's equipment
     * (measured, see docs/reference/data-sources-team.md). A girl
     * therefore ranks partly on who currently wears the good gear, which is
     * why a team should be built after "Unequip All". Falls back to
     * carac1/2/3 when caracs is absent.
     */
    static caracsSum(girl: GirlData): number {
        const src = girl.caracs ?? { carac1: girl.carac1, carac2: girl.carac2, carac3: girl.carac3 };
        return (Number(src.carac1) || 0)
             + (Number(src.carac2) || 0)
             + (Number(src.carac3) || 0);
    }

    /**
     * Spec eligible-pool filter: Mythic + Legendary 5*.
     *
     * Cross-class girls are kept; the leader rule does not consider player
     * class as a tiebreaker.
     */
    static filterEligible(girls: GirlData[]): GirlData[] {
        return girls.filter(g => {
            if (g.rarity === 'mythic') return true;
            if (g.rarity === 'legendary') return (g.nb_grades || 0) >= 5;
            return false;
        });
    }

    static getTier5Skill(element: ElementType): Tier5Skill {
        return ELEMENT_TO_TIER5[element];
    }

    static getTier3Category(element: ElementType): TraitCategory {
        return ELEMENT_TO_TIER3_CATEGORY[element];
    }

    /**
     * Trait value for a girl based on her element-pair Tier-3 category.
     * Returns undefined when the field is missing.
     */
    static getTraitValue(girl: GirlData): string | undefined {
        const category = ELEMENT_TO_TIER3_CATEGORY[girl.element];
        switch (category) {
            case 'eyeColor':  return girl.eyeColor;
            case 'hairColor': return girl.hairColor;
            case 'zodiac':    return girl.zodiac;
            case 'position':  return girl.position;
        }
    }

    /**
     * Per-element power coefficient. Tiebreaker in the leader pick (key 7),
     * in Pos-2-7-Regel sub-group ordering and score comparison, and in
     * Cluster-Wahl-Regel step 2 when no trait category resolves.
     */
    static getElementPowerCoeff(element: ElementType): number {
        return ELEMENT_POWER_COEFF[element] ?? 1.0;
    }
}