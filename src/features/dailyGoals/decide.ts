// decide.ts -- which chests to claim and which goals to remember. Pure.

import { type RewardData, readRewardTypeFromData } from "../../game/rewardSlot";
import type { KKDailyGoal } from "../../game/types/KKDailyGoal";

/** So close to the new goals that every chest is claimed, whatever it holds. */
export function isLastChance(secondsUntilNewGoals: number, maxRemainingSeconds: number): boolean {
    return secondsUntilNewGoals > 0 && secondsUntilNewGoals <= maxRemainingSeconds;
}

/** The first reward type of a chest that is not wanted, null when all are. Throws on a chest without data. */
export function findUnwantedRewardType(rewards: Iterable<RewardData | null | undefined> | undefined, wanted: readonly string[]): string | null {
    for (const reward of rewards!) {
        const type = readRewardTypeFromData(reward);
        if (!wanted.includes(type)) return type;
    }
    return null;
}

/** The open goals that lead to one of the given pages. */
export function selectSupportedGoals(goals: (KKDailyGoal | null)[], anchors: readonly string[]): KKDailyGoal[] {
    return goals.filter((goal): goal is KKDailyGoal =>
        !!goal && goal.progress_data.current < goal.progress_data.max && anchors.includes(goal.anchor));
}
