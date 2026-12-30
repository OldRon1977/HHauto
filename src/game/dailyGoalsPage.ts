// dailyGoalsPage.ts -- the elements of the daily goals page
// (activities.html?tab=daily_goals), and the worship energy of the home page,
// where a pantheon daily goal is marked.

import type { RewardData } from "./rewardSlot";

/** The classes by which the game makes room for an ad above the goals. */
export function removeDailyGoalsAdHeight(): void {
    if ($("#daily_goals #ad_activities").length) {
        $("#daily_goals .daily-goals-objectives-container").removeClass("height-for-ad").removeClass("height-with-ad");
    }
}

/** The countdown to the next goals, null when the page has none. */
export function readNewGoalsText(): string | null {
    const timer = $("#daily_goals .daily-goals-timer span[rel=expires]");
    return timer.length > 0 ? timer.text() : null;
}

export function findRewardTiers(): JQuery<HTMLElement> {
    return $("#daily_goals .progress-section .progress-bar-rewards-container .progress-bar-reward");
}

export function findTierClaimButton(tier: HTMLElement): JQuery<HTMLElement> {
    return $("button[rel='claim']", tier);
}

/** The rewards of a tier's chest, [] for a tier without a chest. */
export function readTierRewards(tier: HTMLElement): Iterable<RewardData | null | undefined> | undefined {
    const chest = $(".progress-bar-rewards-container", tier);
    return chest.length > 0 ? chest.data("rewards") : [];
}

export function readPotionsText(): string {
    return $(".progress-section div.potions-total > div > p").text();
}

export function findWorshipData(): JQuery<HTMLElement> {
    return $("#worship_data");
}

export function hasDailyGoalMark(worship: JQuery<HTMLElement>): boolean {
    return $(".daily_goals_potion_icn", worship).length > 0;
}
