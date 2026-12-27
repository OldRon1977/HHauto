// skillScrolls.ts -- the scrolls ("bulbs") a team still needs for the skills the
// team calculation counts: five tiers for the leader, four for the others.

import { logHHAuto } from "../../core/log/log";
import type { KKTeamGirl } from "../../game/types/KKTeamGirl";

/** In the order they are shown. */
export const SCROLL_RARITIES = ["Mythic", "Legendary", "Epic", "Rare", "Common"] as const;
export type ScrollRarity = Lowercase<typeof SCROLL_RARITIES[number]>;
export type NeededScrolls = Record<ScrollRarity, number>;

/** The scrolls of one girl by her number of grades. */
type ScrollsByGrades = Record<number, { fiveTiers: number, fourTiers: number }>;

const SCROLLS_PER_GIRL: Record<ScrollRarity, ScrollsByGrades> = {
    mythic: { 6: { fiveTiers: 31, fourTiers: 26 } },
    legendary: { 5: { fiveTiers: 27, fourTiers: 23 }, 3: { fiveTiers: 19, fourTiers: 19 } },
    epic: { 5: { fiveTiers: 25, fourTiers: 22 }, 3: { fiveTiers: 18, fourTiers: 18 } },
    rare: { 5: { fiveTiers: 21, fourTiers: 19 }, 3: { fiveTiers: 16, fourTiers: 16 } },
    common: { 5: { fiveTiers: 19, fourTiers: 18 }, 3: { fiveTiers: 15, fourTiers: 15 }, 1: { fiveTiers: 9, fourTiers: 9 } },
};

/** The leader comes first. */
export function calculateNeededScrolls(teamGirls: KKTeamGirl[]): NeededScrolls {
    const needed: NeededScrolls = {
        mythic: sumNeeded(teamGirls, "mythic"),
        legendary: sumNeeded(teamGirls, "legendary"),
        epic: sumNeeded(teamGirls, "epic"),
        rare: sumNeeded(teamGirls, "rare"),
        common: sumNeeded(teamGirls, "common"),
    };
    logHHAuto(`Needed ${needed.mythic} mythic scrolls, ${needed.legendary} legendary scrolls, ${needed.epic} epic scrolls, ${needed.rare} rare scrolls and ${needed.common} common scrolls for the current team`);
    return needed;
}

/**
 * Girls of the same rarity and number of grades are counted together: points
 * one of them holds beyond her tiers lower what the others need.
 */
function sumNeeded([leader, ...others]: KKTeamGirl[], rarity: ScrollRarity): number {
    let sum = 0;
    for (const [grades, { fiveTiers, fourTiers }] of Object.entries(SCROLLS_PER_GIRL[rarity])) {
        const isOfGroup = ({ girl }: KKTeamGirl) => girl.rarity === rarity && Number(girl.nb_grades) === Number(grades);
        const members = others.filter((girl) => girl.girl && isOfGroup(girl));
        const isLeaderOfGroup = isOfGroup(leader);
        const full = members.length * fourTiers + (isLeaderOfGroup ? fiveTiers : 0);
        const spent = [...members, ...(isLeaderOfGroup ? [leader] : [])]
            .reduce((points, girl) => points + countSpentPoints(girl), 0);
        if (members.length > 0) {
            logHHAuto(`Found ${members.length} ${rarity} girls with ${grades} grades in the team.`);
            logHHAuto(`Total skill points used by ${rarity}_${grades} girls in the team: ${spent}/${full}`);
        }
        sum += Math.max(0, full - spent);
    }
    return sum;
}

function countSpentPoints(girl: KKTeamGirl): number {
    const tiers: { skill_points_used?: number }[] = Object.values(girl.skill_tiers_info);
    return Number(tiers.reduce((points, tier) => points + (tier.skill_points_used || 0), 0));
}
