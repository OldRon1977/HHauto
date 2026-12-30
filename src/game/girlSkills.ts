// girlSkills.ts -- the skills of the girls: what the waifu page knows about them, and the game's call that resets them.

import { sendGameAction } from "./ajax";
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
    const girls = getHHVars("girls_data_list") as Record<string, KKHaremGirl>;
    return Object.values(girls).map((girl) => {
        const tiers: { skill_points_used?: number }[] = Object.values(girl.skill_tiers_info);
        return {
            id: girl.id_girl,
            rarity: girl.rarity,
            spentScrolls: Number(tiers.reduce((sum, tier) => sum + (tier.skill_points_used || 0), 0)),
        };
    });
}

/**
 * False when the game refuses or does not answer, see sendGameAction. Any
 * answer counts as done, whatever is in it. The page's address is back in
 * every case.
 */
export function resetGirlSkills(girlId: number): Promise<boolean> {
    return new Promise((resolve) => {
        const currentPage = window.location.pathname + window.location.search;
        const finish = (isReset: boolean) => {
            window.history.replaceState(null, '', addNutakuSession(currentPage));
            resolve(isReset);
        };
        // The game checks the referer: the call has to come from the girl's page.
        window.history.replaceState(null, '', addNutakuSession('/girl/' + girlId + '?resource=skills'));
        sendGameAction({ action: "girl_skills_reset", id_girl: girlId }, () => finish(true), () => finish(false));
    });
}
