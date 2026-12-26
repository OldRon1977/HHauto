// girlSkills.ts -- the skills of the girls: what the waifu page knows about them, and the game's call that resets them.

import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "./ajax";
import { getHHVars } from "./gameVars";
import { addNutakuSession } from "./PageNavigationService";
import type { KKHaremGirl } from "./types/KKHaremGirl";

export interface GirlSkills {
    id: number | string;
    rarity: string;
    /** The skill points used over all tiers, one scroll each. */
    spentScrolls: number;
}

/** The girls of the waifu page; throws when the page has no list. */
export function readWaifuPageGirlSkills(): GirlSkills[] {
    const girls: Record<string, KKHaremGirl> = getHHVars("girls_data_list");
    return Object.values(girls).map((girl) => {
        const tiers: { skill_points_used?: number }[] = Object.values(girl.skill_tiers_info);
        return {
            id: girl.id_girl,
            rarity: girl.rarity,
            spentScrolls: Number(tiers.reduce((sum, tier) => sum + (tier.skill_points_used || 0), 0)),
        };
    });
}

/** False when the call fails. Any answer counts as done, whatever is in it. */
export function resetGirlSkills(girlId: number): Promise<boolean> {
    return new Promise((resolve) => {
        const currentPage = window.location.pathname + window.location.search;
        // The game checks the referer: the call has to come from the girl's page.
        // After a failed call the address stays the girl's.
        window.history.replaceState(null, '', addNutakuSession('/girl/' + girlId + '?resource=skills'));
        getHHAjax()!({ action: "girl_skills_reset", id_girl: girlId }, () => {
            window.history.replaceState(null, '', addNutakuSession(currentPage));
            resolve(true);
        }, (err: unknown) => {
            logHHAuto('Error occured during girl skills reset', err);
            resolve(false);
        });
    });
}
