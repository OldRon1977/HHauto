// A girl in a team on the pre-battle page of the penta drill. Only the fields the
// script reads through this type are listed.

export interface KKPentaDrillGirl {
    id_girl: number;
    level: number;
    /** The level at which the next awakening is due. */
    level_cap: number;
    /** Gems of her element. */
    awakening_costs: number;
    girl: { name: string; element: string };
}
