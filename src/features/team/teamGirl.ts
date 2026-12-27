// teamGirl.ts -- The girl as the team selection reads her.
//
// Depends on: game/types/FighterTypes.ts (ElementType)
// Used by: girlRating.ts, skillModel.ts, teamCandidates.ts,
//   teamModel.ts, teamSwaps.ts, leagueScore.ts, gearTieBreak.ts,
//   effectivePower.ts, TeamSelectionPopup.ts, TeamModule.ts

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

export type SkillTierInfo = Record<string, { skill_points_used?: number } & Record<string, unknown>>;
