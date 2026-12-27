// TeamRubrics.ts -- the game behind the rubrics of the team popup: constructed
// girls, and the answers to what a calculation asks.
//
// The game's team calculation is drawn with round numbers and no harem
// synergies, so a rubric can be worked out by hand:
//   ego = 10 x sum, damage = 2 x sum x (1 + 2 % per darkness girl), defense = sum
// where sum is the sum of the seven girls' caracs.

import type { TeamPageGirl } from "./TeamPages";

const game = unsafeWindow as unknown as Record<string, unknown>;

export type Params = Record<string, unknown>;

interface PageGirl {
    id_girl: number;
    element: string;
    caracs: { carac1: number; carac2: number; carac3: number };
}

/** level x (1 + 0.3 x grades) / 10 at level 750 with six grades. */
const FULL_FACTOR = 210;

interface GirlOptions {
    level?: number;
    graded?: number;
    rarity?: string;
    grades?: number;
    spent?: number[];
    fields?: Record<string, unknown>;
}

/**
 * A girl whose three caracs are `carac` each once she has level 750 and six
 * grades, without gear, skills and blessing. That is what she is by default;
 * with less the page carries correspondingly less.
 */
export function rubricGirl(id: number, carac: number, options: GirlOptions = {}): TeamPageGirl {
    const { level = 750, graded = 6, rarity = "mythic", grades = 6, spent, fields } = options;
    const today = carac / FULL_FACTOR * (level * (1 + 0.3 * graded) / 10);
    return {
        id, rarity, grades, level, graded, spent,
        fields: { caracs: { carac1: today, carac2: today, carac3: today }, ...fields },
    };
}

/** What the game answers to team_calculate_caracs. */
export function calculateLikeTheGame(params: Params, damageFactor = 1): unknown {
    const ids = (params.girls as string[]).map(Number);
    const members = (game.availableGirls as PageGirl[]).filter(({ id_girl }) => ids.includes(id_girl));
    const sum = members.reduce((total, { caracs }) => total + caracs.carac1 + caracs.carac2 + caracs.carac3, 0);
    const darkness = members.filter(({ element }) => element === "darkness").length;
    return {
        success: true,
        caracs: { ego: 10 * sum, damage: 2 * sum * (1 + 0.02 * darkness) * damageFactor, defense: sum, chance: 1000 },
    };
}

/** The page's synergies: the harem adds nothing. */
export const NO_HAREM_SYNERGIES = ["darkness", "fire", "light", "nature", "psychic", "stone", "sun", "water"]
    .map((type) => ({ element: { type }, harem_bonus_multiplier: 0 }));

/** An opponent of the stored league list who falls to the first hit. */
export const weakOpponent = (openFights: number) => ({
    openFights,
    player: {
        damage: 1, defense: 0, remaining_ego: 1, chance: 1000,
        team: {
            theme_elements: [],
            girls: Array.from({ length: 7 }, () => ({ skill_tiers_info: {}, girl: { element_data: { type: "fire" } } })),
            synergies: ["fire", "stone", "sun", "water"].map((type) => ({ element: { type }, bonus_multiplier: 0 })),
        },
    },
});
