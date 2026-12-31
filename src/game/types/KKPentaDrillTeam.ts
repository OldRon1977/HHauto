// A team of the penta drill, in the arena and on the edit page, and a girl of the
// edit page. Only the fields the script reads through these types are listed.

export interface KKPentaDrillTeam {
    id_team: number;
    /** From 1 to 5. */
    slot_index: number;
    girls_ids: number[];
}

export interface KKPentaDrillCandidate {
    id_girl: number;
    name: string;
    rarity: string;
    element: string;
    level: number;
    xp: number;
    /** How often she has been awakened. */
    awakening_level: number;
}
