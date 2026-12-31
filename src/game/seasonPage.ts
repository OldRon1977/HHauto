// seasonPage.ts -- the elements and data of the season reward page (season.html).

import { ConfigHelper } from "./ConfigHelper";

/** Where the game says whether the pass is owned. */
export const SEASON_PASS = {
    globals: ['season_has_pass'],
    purchase: '#gsp_btn_holder',
} as const;

/** The slots of the halves still to claim, inside one tier. */
export const SEASON_HALVES = {
    free: ".free_reward.reward_is_claimable .slot",
    paid: ".pass_reward.reward_is_claimable .slot",
} as const;

/** The rewards that read claimable; without the pass only the free ones. */
export function findRewardsToClaim(isPassOwned: boolean): HTMLElement[] {
    const limitClassPass = isPassOwned ? "" : ".free_reward";
    return $("#seasons_tab_container .rewards_pair .reward_wrapper.reward_is_claimable" + limitClassPass).toArray();
}

/** Whether a reward belongs to the half of the pass. */
export function isPassReward(reward: HTMLElement): boolean {
    return reward.classList.contains("pass_reward");
}

/** The slot inside a reward. */
export function findRewardSlot(reward: HTMLElement | JQuery<HTMLElement>): HTMLElement | undefined {
    return $(".slot, .shards_girl_ico", reward)[0];
}

/** The number of the tier a reward belongs to. */
export function readTierOfReward(reward: HTMLElement): string {
    return $(".tier_number", $(reward).parent())[0].innerText;
}

/** The reward in the preview, empty when there is none. */
export function findPreviewReward(): JQuery<HTMLElement> {
    return $("#preview_placeholder .reward_wrapper.reward_is_claimable, #preview_placeholder .reward_wrapper.reward_is_next");
}

/** The number of the tier the preview shows. */
export function readPreviewTier(): string {
    return $("#preview_tier")[0].innerText.split(" ")[1];
}

/** The button that claims the reward in the preview. */
export function findPreviewClaimButton(): HTMLElement {
    return $("#claim_btn_s")[0];
}

export function findClaimAllButtons(): JQuery<HTMLElement> {
    return $(ConfigHelper.getHHScriptVars("selectorClaimAllRewards"));
}

/** The tiers the recap looks at for open rewards. */
export function findRewardPairs(): HTMLElement[] {
    return $('.rewards_pair').toArray();
}

/** The tiers that are not hidden. */
export function findShownPairs(): HTMLElement[] {
    return $('.rewards_pair:not([style*="display:none"]):not([style*="display: none"])').toArray();
}

/** The ticks of the claimed rewards of a tier. */
export function findShownTicks(pair: HTMLElement): JQuery<HTMLElement> {
    return $(pair).find('.tick_s:not([style*="display:none"]):not([style*="display: none"])');
}

/** Whether claimed tiers are hidden already, by this or by another script. */
export function isClaimedHidden(): boolean {
    return $('.HHaHidden').length > 0 || $('.script-hide-claimed').length > 0  /*OCD*/;
}

/** Lets the row of tiers be as wide as what is left in it. */
export function fitRewardsRow(): void {
    $('.rewards_seasons_row').css('width', 'max-content');
}

/** Where the recap goes. */
export function findOverviewSlot(): JQuery<HTMLElement> {
    return $('.seasons_controls_holder_global');
}

export function findFindOpponentsButton(): HTMLElement | undefined {
    return $('.seasons_controls_holder a[href*="season-arena"] .blue_button_L').get(0) as HTMLElement | undefined;
}
