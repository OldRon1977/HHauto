// girlSkills.ts -- the skills of the girls: what the waifu page knows about them, and the game's call that resets them.

import { logHHAuto } from "../core/log/log";
import { callGame, getHHAjax } from "./ajax";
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
 * Like resetGirlSkills, for a run over many girls: false also when no answer
 * comes within `timeoutMs`, and the page's address is back in every case.
 */
export async function resetGirlSkillsInTime(girlId: number, timeoutMs: number): Promise<boolean> {
    const currentPage = window.location.pathname + window.location.search;
    window.history.replaceState(null, '', addNutakuSession('/girl/' + girlId + '?resource=skills'));
    const answer = await callGame({ action: "girl_skills_reset", id_girl: girlId }, timeoutMs,
        (err) => { logHHAuto('girl_skills_reset failed: ' + String(err)); });
    window.history.replaceState(null, '', addNutakuSession(currentPage));
    return Boolean(answer);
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
