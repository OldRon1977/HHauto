// teamGirl.ts -- The girl as the team selection reads her, and the mapping of
// an availableGirls entry onto it (toGirlData).
//
// Depends on: game/types/FighterTypes.ts (ElementType), game/teamPage.ts
//   (AvailableGirl)
// Used by: girlRating.ts, skillModel.ts, teamCandidates.ts,
//   teamModel.ts, teamSwaps.ts, leagueScore.ts, gearTieBreak.ts,
//   effectivePower.ts, rubricText.ts, whyNot.ts,
//   whyNotText.ts

import type { AvailableGirl } from "../../game/teamPage";
import type { ElementType } from "../../game/types/FighterTypes";

export type RarityType =
    | 'starting' | 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type TraitCategory = 'eyeColor' | 'hairColor' | 'zodiac' | 'position';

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
    skill_tiers_info?: unknown;
    caracs?: { carac1: number; carac2: number; carac3: number };
    // Tier-3 trait fields
    zodiac?: string;
    hairColor?: string;
    eyeColor?: string;
    position?: string;
    // The second colours count for a colour blessing only.
    hairColor2?: string;
    eyeColor2?: string;
    // Blessing data (game API). The team builder reads it via features/team/blessings.ts.
    blessingBonuses?: unknown;
    // Per-context blessed flags, mapped from the game fields
    // can_be_blessed (league / pvp_v3) and can_be_blessed_pvp4
    // (labyrinth / pvp_v4 incl. the weekly Role blessing).
    can_be_blessed_league?: boolean;
    can_be_blessed_labyrinth?: boolean;
}

export type SkillTierInfo = Record<string, { skill_points_used?: number } & Record<string, unknown>>;

export function indexGirls(girls: GirlData[]): Map<number, GirlData> {
    return new Map(girls.map((girl) => [girl.id_girl, girl]));
}

/** Her name, or her id when she is not among the girls. */
export function getGirlName(girls: GirlData[], id: number): string {
    return girls.find((girl) => girl.id_girl === id)?.name ?? String(id);
}

/** The girls of a team in the team's order; ids without a girl are left out. */
export function pickGirls(girlsById: Map<number, GirlData>, ids: number[]): GirlData[] {
    return ids.map((id) => girlsById.get(id)).filter((girl) => girl !== undefined);
}

/**
 * Map one raw availableGirls entry (game DOM/window data) onto the
 * GirlData interface the team builder consumes. Pure: no side effects,
 * no DOM access.
 *
 * The game flags can_be_blessed / can_be_blessed_pvp4 are mapped to
 * the speaking names can_be_blessed_league / can_be_blessed_labyrinth
 * so features/team/blessings.ts has an authoritative blessed-or-not flag per
 * context (league = pvp_v3 blessings, labyrinth = pvp_v4 incl. the
 * weekly Role blessing).
 */
export function toGirlData(g: AvailableGirl): GirlData {
    return ({
        id_girl: Number(g.id_girl),
        name: g.name || '',
        carac1: Number(g.carac1 || 0),
        carac2: Number(g.carac2 || 0),
        carac3: Number(g.carac3 || 0),
        level: Number(g.level || 1),
        class: typeof g.class === 'number' ? g.class : undefined,
        element: (g.element_data?.type || g.element || 'fire') as ElementType,
        rarity: (g.rarity || 'common') as RarityType,
        graded: Number(g.graded || 0),
        nb_grades: Number(g.nb_grades || 0),
        caracs: g.caracs ? {
            carac1: Number(g.caracs.carac1 || 0),
            carac2: Number(g.caracs.carac2 || 0),
            carac3: Number(g.caracs.carac3 || 0),
        } : undefined,
        skill_tiers_info: g.skill_tiers_info,
        // Keep raw zodiac glyph; traitLine strips it for display
        zodiac: g.zodiac || undefined,
        hairColor: g.hair_color1 || undefined,
        eyeColor: g.eye_color1 || undefined,
        hairColor2: g.hair_color2 || undefined,
        eyeColor2: g.eye_color2 || undefined,
        position: g.position_img ? String(g.position_img).replace('.png', '') : undefined,
        blessingBonuses: g.blessing_bonuses || undefined,
        ...(typeof g.can_be_blessed === 'boolean' ? { can_be_blessed_league: g.can_be_blessed } : {}),
        ...(typeof g.can_be_blessed_pvp4 === 'boolean' ? { can_be_blessed_labyrinth: g.can_be_blessed_pvp4 } : {}),
    }) as GirlData;
}
