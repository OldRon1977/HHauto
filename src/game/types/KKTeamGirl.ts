// Raw API model for a girl assigned to the player's active team.
// Wraps the underlying KKHaremGirl with skill tier info.

import type { KKHaremGirl } from "./KKHaremGirl";

export class KKTeamGirl {
    girl: KKHaremGirl;
    skill_tiers_info: KKHaremGirl["skill_tiers_info"];
    id_girl: number;
}