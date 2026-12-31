// decide.ts -- which opponent to fight, and what a girl reward of a fight is.

import { safeJsonParse } from "../../core/json";
import type { LoveRaid } from "../../game/LoveRaid";
import type { ArenaOpponent } from "../../mechanics/seasonArena";

export const LAST_TIER = 63;
const MIN_MOJO = 8;

const RANK = { plus: 1, close: 0, minus: -1 };

export interface OpponentChoice {
    isLastTierPassed: boolean;
    isLowMojoPreferred: boolean;
    isLowMojoSkipped: boolean;
    kisses: number;
    kissCap: number;
}

/**
 * The index of the opponent to fight, -1 to wait for better ones. Green beats
 * orange beats red; among equals the first difference decides.
 *
 * Preferring low mojo (#1360) turns only the mojo comparison around: the script
 * still fights what it can beat, for players who want many winnable fights
 * instead of a high rank.
 */
export function chooseOpponent(opponents: readonly ArenaOpponent[], choice: OpponentChoice): number {
    let chosen: { index: number, rank: number, win: number, mojo: number, gains: number } | undefined;

    opponents.forEach((opponent, index) => {
        const candidate = {
            index,
            rank: RANK[opponent.simu.scoreClass],
            win: Number(opponent.simu.win),
            mojo: Number(opponent.mojo),
            gains: Number(opponent.aff) + Number(opponent.exp),
        };
        if (!chosen || chosen.rank < candidate.rank) {
            chosen = candidate;
            return;
        }
        if (chosen.rank !== candidate.rank) return;

        const win = candidate.win - chosen.win;
        const mojo = choice.isLowMojoPreferred ? chosen.mojo - candidate.mojo : candidate.mojo - chosen.mojo;
        const gains = candidate.gains - chosen.gains;
        const order =
            candidate.rank === RANK.minus ? [mojo, win]
                : candidate.rank === RANK.close ? [win]
                    : choice.isLastTierPassed ? [win, mojo, gains]
                        : [mojo, gains, win];
        const decisive = order.find(difference => difference !== 0);
        if (decisive !== undefined && decisive > 0) chosen = candidate;
    });

    if (!chosen) return -1;
    // Skipping low mojo waits for a richer opponent, preferring low mojo asks
    // for the poorest one. Both at once would wait out nearly every round, so
    // the waiting stands down (the menu greys the row out); the stored setting
    // stays. No waiting either when the next kiss would be lost.
    if (!choice.isLowMojoPreferred && choice.isLowMojoSkipped && chosen.mojo < MIN_MOJO
        && !choice.isLastTierPassed && choice.kisses < choice.kissCap - 1) {
        return -1;
    }
    return chosen.index;
}

/**
 * The choice among the opponents with a wanted reward only. A red one is no
 * choice while any of the three can be beaten: the script fights what it can beat.
 * "noReward" when nobody is left, else as chooseOpponent.
 */
export function chooseWantedOpponent(
    opponents: readonly ArenaOpponent[], isWanted: readonly boolean[], choice: OpponentChoice,
): number | "noReward" {
    const isAnyBeatable = opponents.some(({ simu }) => simu.scoreClass !== "minus");
    const wanted = opponents
        .map((opponent, index) => ({ opponent, index }))
        .filter(({ opponent, index }) => isWanted[index] && !(isAnyBeatable && opponent.simu.scoreClass === "minus"));
    if (wanted.length === 0) return "noReward";
    const chosen = chooseOpponent(wanted.map(({ opponent }) => opponent), choice);
    return chosen < 0 ? -1 : wanted[chosen].index;
}

/**
 * - "girl": at least one reward girl is not owned yet
 * - "skinOnly": every reward girl is owned, a skin is offered
 * - "none": shards listed, all girls owned, no skin
 * - "unknown": no shard list on the opponent; the caller falls back
 */
export type SeasonGirlReward = "girl" | "skinOnly" | "none" | "unknown";

type SeasonOpponentRewards = {
    shards?: readonly { is_girl_owned?: boolean }[];
    grade_skins?: readonly unknown[];
} | null | undefined;

/**
 * The girl slot of an opponent, from its `rewards` in the page's `opponents`
 * list (#1926). Repeats the game's rule in shared.js: the slot shows the shards
 * not `is_girl_owned`, else `grade_skins`. Read from the game code, not yet
 * from a live season raid.
 */
export function judgeGirlReward(rewards: SeasonOpponentRewards): SeasonGirlReward {
    if (!rewards || !Array.isArray(rewards.shards) || rewards.shards.length === 0) return "unknown";
    if (rewards.shards.some(shard => !shard?.is_girl_owned)) return "girl";
    return Array.isArray(rewards.grade_skins) && rewards.grade_skins.length > 0 ? "skinOnly" : "none";
}

/**
 * True when the season raids say every girl in the fight rewards is fully
 * owned, so the reward can only be a skin. False for an unknown format or girl
 * and without raid data, so stale data never blocks fights. Only for opponents
 * whose page data has no shard list: the stored raids can lag behind.
 */
export function isRewardSkinOnly(dataRewardsList: readonly string[], raids: readonly LoveRaid[]): boolean {
    const rewardGirls: { id_girl?: number | string }[] = [];
    for (const dataRewards of dataRewardsList) {
        const parsed = safeJsonParse<{ id_girl?: number | string }[]>(dataRewards, []);
        if (Array.isArray(parsed)) rewardGirls.push(...parsed);
    }
    if (rewardGirls.length === 0 || raids.length === 0) return false;
    return rewardGirls.every(rewardGirl => raids.some(raid =>
        Number(raid.id_girl) === Number(rewardGirl?.id_girl) && raid.girl_shards >= 100));
}
