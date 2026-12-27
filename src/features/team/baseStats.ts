// baseStats.ts -- The girls as "Unequip & Unskill" would leave them,
// calculated instead of reset.
//
// Why: the team calculation must not prefer a girl for the gear and the
// skills she holds today. Stuff Team and Best gear move both onto whichever
// team is picked; read from the game's caracs, the team that holds them wins
// every calculation again. Measured on a live account: without this, the
// calculation returned the equipped team itself.
//
// What a girl is worth without gear and skills follows from her definition:
//
//   carac = definition carac x level x (1 + 0.3 x grades) / 10 x league blessing
//
// Measured exact to 0.01 on two games (1,681 and 1,826 girls without gear and
// Tier-2 points). Only gear and Tier 2 sit in the caracs on top of that; Tier
// 1, 3, 4 and 5 do not. A girl without gear is therefore read back from her
// caracs, Tier 2 taken out by its formula; only girls with gear need their
// definition, which availableGirls does not carry -- get_girls_list (the harem
// list, 24 girls per request) does.
// Definitions never change for a girl, so they are kept in storage and
// fetched once (definitions.ts).

import { calculateBlessingMultiplier } from './blessings';
import { withoutTier2 } from './skillModel';

export type Definition = [number, number, number];

/** 'now': today's level and grades; 'full': level 750 and every grade. */
export type BaseHorizon = 'now' | 'full';

export interface BaseCaracs { carac1: number; carac2: number; carac3: number }

/** The fields of an availableGirls entry the calculation reads. */
export interface BaseRawGirl {
    id_girl?: unknown;
    level?: unknown;
    graded?: unknown;
    nb_grades?: unknown;
    caracs?: Partial<BaseCaracs>;
    carac1?: unknown; carac2?: unknown; carac3?: unknown;
    armor?: unknown;
    skill_tiers_info?: unknown;
    blessing_bonuses?: unknown;
    [key: string]: unknown;
}

const FULL_LEVEL = 750;

export function gearPieces(raw: BaseRawGirl): number {
    const armor = raw.armor;
    if (Array.isArray(armor)) return armor.length;
    return armor && typeof armor === 'object' ? Object.keys(armor).length : 0;
}

export function tierPoints(raw: BaseRawGirl, tier: number): number {
    const info = raw.skill_tiers_info as Record<string, { skill_points_used?: unknown } | null> | undefined;
    return Number(info?.[String(tier)]?.skill_points_used) || 0;
}

/**
 * True when her definition can be read back from her caracs: no gear,
 * and Tier 2 -- if she holds it -- is taken out by its formula, which
 * needs her class.
 */
export function isReadable(raw: BaseRawGirl): boolean {
    if (gearPieces(raw) > 0) return false;
    const cls = Number(raw.class);
    return tierPoints(raw, 2) === 0 || cls === 1 || cls === 2 || cls === 3;
}

function levelFactor(level: number, grades: number): number {
    return level * (1 + 0.3 * grades) / 10;
}

function caracsOf(raw: BaseRawGirl): BaseCaracs {
    const c = raw.caracs ?? {};
    return {
        carac1: Number(c.carac1 ?? raw.carac1) || 0,
        carac2: Number(c.carac2 ?? raw.carac2) || 0,
        carac3: Number(c.carac3 ?? raw.carac3) || 0,
    };
}

/**
 * A girl's definition, read back from her caracs; Tier 2 is taken out
 * first (withoutTier2 in skillModel.ts). Null for a girl with gear.
 */
export function definitionFromCaracs(raw: BaseRawGirl): Definition | null {
    if (!isReadable(raw)) return null;
    const blessing = calculateBlessingMultiplier(raw, 'league');
    const f = levelFactor(Number(raw.level) || 0, Number(raw.graded) || 0) * blessing;
    if (!(f > 0)) return null;
    const c = withoutTier2(caracsOf(raw), Number(raw.class), tierPoints(raw, 2), blessing);
    if (!c) return null;
    return [c.carac1 / f, c.carac2 / f, c.carac3 / f];
}

/** Her caracs without gear and skills, today or fully developed. */
export function baseCaracs(raw: BaseRawGirl, definition: Definition, horizon: BaseHorizon): BaseCaracs {
    const level = horizon === 'full' ? FULL_LEVEL : Number(raw.level) || 0;
    const grades = horizon === 'full' ? Number(raw.nb_grades) || 0 : Number(raw.graded) || 0;
    const f = levelFactor(level, grades) * calculateBlessingMultiplier(raw, 'league');
    return { carac1: definition[0] * f, carac2: definition[1] * f, carac3: definition[2] * f };
}

/**
 * The girl as Unequip & Unskill would leave her: no gear, no skill
 * points, caracs from the definition. Without a definition she stays as
 * she is (and keeps what she holds).
 */
export function withoutGearAndSkills<T extends BaseRawGirl>(raw: T, definition: Definition | null | undefined, horizon: BaseHorizon): T {
    const def = definition ?? definitionFromCaracs(raw);
    if (!def) return raw;
    const caracs = baseCaracs(raw, def, horizon);
    const info = (raw.skill_tiers_info ?? {}) as Record<string, Record<string, unknown> | null>;
    const zeroed: Record<string, unknown> = {};
    for (const [tier, t] of Object.entries(info)) zeroed[tier] = t ? { ...t, skill_points_used: 0 } : t;
    return {
        ...raw,
        caracs,
        carac1: caracs.carac1, carac2: caracs.carac2, carac3: caracs.carac3,
        caracs_sum: caracs.carac1 + caracs.carac2 + caracs.carac3,
        armor: [],
        skill_tiers_info: zeroed,
    };
}

/** Girls whose definition cannot be read back from their caracs. */
export function girlsNeedingDefinition(raws: BaseRawGirl[]): number[] {
    return raws.filter(r => !isReadable(r)).map(r => Number(r.id_girl));
}
