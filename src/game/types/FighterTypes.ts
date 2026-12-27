// FighterTypes.ts -- the words the game uses for elements and hero classes,
// and the shape of one side of a fight.

export type ElementType =
    | 'fire' | 'water' | 'nature' | 'stone'
    | 'sun' | 'darkness' | 'psychic' | 'light';

export type PlayerClass = 1 | 2 | 3;

/** Skill tiers as the game sends them, reduced to the points used. */
export type SkillTiers = Record<string, { skill_points_used?: number } | undefined>;

/** One side of a league fight in the shape createBattlePlayers reads. */
export interface FighterData {
    damage: number;
    defense: number;
    remaining_ego: number;
    chance: number;
    nickname?: string;
    team: {
        theme_elements: { type: string }[];
        synergies: { element: { type: string }; bonus_multiplier: number }[];
        girls: { skill_tiers_info: SkillTiers; girl: { element_data: { type: string } } }[];
    };
}

export type FighterTeam = FighterData["team"];
