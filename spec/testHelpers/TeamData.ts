// Constructed team data in the game's raw (snake_case) shape, for the team,
// battle and gear theme tests. All values are invented; the bonus identifiers
// are the game's own constants.

import type { ElementType } from '../../src/Service/TeamScoringService';

export interface RawSynergy {
    element: { type: ElementType };
    bonus_identifier: string;
    bonus_multiplier: number;
}

export interface RawTeam {
    id_team: number | null;
    theme: ElementType | null;
    theme_elements: Array<{ type: ElementType }>;
    girls: Array<{ id_girl: number }>;
    synergies: RawSynergy[];
}

/** The game keys skills by skill id. A flat skill carries
 *  percentage_value null, neither 0 nor a missing key. */
export interface RawSkill {
    id_skill: number;
    tier: number;
    skill: {
        id_skill: number;
        tier: number;
        flat_value: number | null;
        percentage_value: number | null;
    };
}

export interface RawSkilledGirl {
    id_girl: number;
    skills: Record<string, RawSkill>;
}

export interface RawAvailableGirl {
    id_girl: number;
    name: string;
    carac1: number;
    carac2: number;
    carac3: number;
    level: number;
    class: number;
    element: ElementType;
    element_data: { type: ElementType };
    rarity: string;
    graded: number;
    nb_grades: number;
    caracs: { carac1: number; carac2: number; carac3: number };
    skill_tiers_info: Record<string, { tier: number; skill_points_used: number }>;
    zodiac: string;
    hair_color1: string;
    eye_color1: string;
    position_img: string;
    blessing_bonuses: Record<string, { carac1: number[]; carac2: number[]; carac3: number[] }>;
    can_be_blessed: boolean;
    can_be_blessed_pvp4: boolean;
}

/** All eight elements, each with its own multiplier so that a mix-up shows. */
const synergies: RawSynergy[] = [
    { element: { type: 'darkness' }, bonus_identifier: 'damage', bonus_multiplier: 0.5 },
    { element: { type: 'light' }, bonus_identifier: 'defense', bonus_multiplier: 0.05 },
    { element: { type: 'psychic' }, bonus_identifier: 'harmony', bonus_multiplier: 0.1 },
    { element: { type: 'fire' }, bonus_identifier: 'critical hit damage', bonus_multiplier: 0.35 },
    { element: { type: 'nature' }, bonus_identifier: 'ego', bonus_multiplier: 0.2 },
    { element: { type: 'stone' }, bonus_identifier: 'critical hit chance', bonus_multiplier: 0.25 },
    { element: { type: 'sun' }, bonus_identifier: 'decrease defense of opponent', bonus_multiplier: 0.15 },
    { element: { type: 'water' }, bonus_identifier: 'Recover on hit', bonus_multiplier: 0.45 },
];

export const themedTeam: RawTeam = {
    id_team: 101,
    theme: 'darkness',
    theme_elements: [{ type: 'darkness' }],
    girls: [1, 2, 3, 4, 5, 6, 7].map(id_girl => ({ id_girl })),
    synergies,
};

export const emptyTeamSlot: RawTeam = {
    id_team: null,
    theme: null,
    theme_elements: [],
    girls: [],
    synergies: synergies.map(s => ({ ...s, bonus_multiplier: 0 })),
};

function skill(id: number, tier: number, flat: number | null, percentage: number | null): RawSkill {
    return {
        id_skill: id,
        tier,
        skill: { id_skill: id, tier, flat_value: flat, percentage_value: percentage },
    };
}

/** Skill 9 is a percent skill, skill 11 a flat one. */
export const skilledGirls: RawSkilledGirl[] = [
    { id_girl: 1, skills: { 9: skill(9, 3, null, 4), 11: skill(11, 1, 50, null) } },
    { id_girl: 2, skills: { 9: skill(9, 3, null, 6), 11: skill(11, 1, 70, null) } },
    { id_girl: 3, skills: { 11: skill(11, 1, 30, null), 12: skill(12, 2, null, 3) } },
];

export const availableGirls: RawAvailableGirl[] = [
    {
        id_girl: 1,
        name: 'Girl A',
        carac1: 900.5,
        carac2: 600,
        carac3: 300,
        level: 500,
        class: 1,
        element: 'stone',
        element_data: { type: 'water' },
        rarity: 'mythic',
        graded: 4,
        nb_grades: 6,
        caracs: { carac1: 900.5, carac2: 600, carac3: 300 },
        skill_tiers_info: { 5: { tier: 5, skill_points_used: 0 } },
        zodiac: '♐︎ Sagittarius',
        hair_color1: 'F00',
        eye_color1: '00F',
        position_img: '4.png',
        blessing_bonuses: { pvp_v3: { carac1: [40], carac2: [40], carac3: [40] } },
        can_be_blessed: true,
        can_be_blessed_pvp4: false,
    },
    {
        id_girl: 2,
        name: 'Girl B',
        carac1: 500,
        carac2: 800,
        carac3: 200,
        level: 450,
        class: 2,
        element: 'fire',
        element_data: { type: 'fire' },
        rarity: 'legendary',
        graded: 3,
        nb_grades: 5,
        caracs: { carac1: 500, carac2: 800, carac3: 200 },
        skill_tiers_info: { 5: { tier: 5, skill_points_used: 2 } },
        zodiac: '♓︎ Pisces',
        hair_color1: '000',
        eye_color1: 'FD0',
        position_img: '7.png',
        blessing_bonuses: { pvp_v3: { carac1: [20], carac2: [20], carac3: [20] } },
        can_be_blessed: false,
        can_be_blessed_pvp4: false,
    },
];
