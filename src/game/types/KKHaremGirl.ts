// A girl as the game pages hand her out. Only the fields the script reads
// through this type are listed.

export interface KKHaremGirl {
    id_girl: number;
    name: string;
    level: number | string;
    /** The level at which the next awakening is due. */
    level_cap: number | string;
    /** The grades she has; nb_grades is the most she can have. */
    graded: number;
    nb_grades: number;
    rarity: string;
    class: number | string;
    element: string;
    figure: number | string;
    /** cur: the experience she has. */
    Xp: { cur: number };
    /** Gems of her element. */
    awakening_costs: number;
    skill_tiers_info: Record<string, { skill_points_used?: number }>;
    /** ava: the addresses of her pictures. */
    images: { ava: string[] };
}
