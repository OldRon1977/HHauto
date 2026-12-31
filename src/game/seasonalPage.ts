// seasonalPage.ts -- the elements of the seasonal event page (seasonal.html).

/** Where the game says whether the pass is owned. */
export const SEASONAL_PASS = {
    globals: ['hero_has_mega_pass'],
    purchase: '#get_mega_pass_kobans_btn',
} as const;

/** The slots of the halves still to claim, inside one tier of the two-row track. */
export const SEASONAL_HALVES = {
    free: ".free-slot:not(.claimed-slot) .slot",
    paid: ".pass-slot.paid-unclaimed .slot",
} as const;

/** The same for the one-row track (an event without a pass), which has no pass half. */
export const SEASONAL_ONE_ROW_HALVES = {
    free: ".mega-slot .slot,.mega-slot .slot_girl_shards",
    paid: "",
} as const;

/** The containers the two rank tabs draw their board into. */
export const RANK_TAB_CONTAINERS = ['#top_ranking_tab_container', '#event_ranking_tab_container'] as const;

const UNCLAIMED_TIER = '.mega-tier.unclaimed';
const UNCLAIMED_TWO_ROW_TIER = '.mega-tier-container:has(.free-slot button.mega-claim-reward)';

// The game draws the two-row track (free row + pass row, one claim
// button per tier inside .free-slot) whenever the event offers a pass,
// owned or not. The pass purchase button only exists while the pass is
// not owned and is removed on purchase, so it cannot tell the layout.
export function isTwoRowTrack(): boolean {
    return $('.mega-tier-container.double-tier').length > 0;
}

/** The countdown to the end of the event, null when the page has none. */
export function readTimeToEndText(): string | null {
    const timer = $('.mega-event-panel .mega-event-container .mega-timer span[rel=expires]');
    return timer.length > 0 ? timer.text() : null;
}

/** The countdowns to the rank reset, one per rank tab that has drawn one. */
export function readRankTimerTexts(): string[] {
    return RANK_TAB_CONTAINERS
        .map(c => $(`${c} .ranking-timer-reset .ranking-timer span[rel=expires]`))
        .filter(el => el.length > 0)
        .map(el => el.first().text());
}

/** The tiers with a reward to claim, as the recap counts them. */
export function findOpenTiers(isTwoRow: boolean): HTMLElement[] {
    return $(isTwoRow ? UNCLAIMED_TWO_ROW_TIER : UNCLAIMED_TIER).toArray();
}

/** The tiers to claim on the tab of the track. */
export function findTiersToClaim(isTwoRow: boolean): HTMLElement[] {
    const track = "#home_tab_container div.bottom-container div.right-part-container";
    return $(isTwoRow
        ? `${track} div.mega-progress-bar-section div.mega-tier-container:has(.free-slot button.mega-claim-reward)`
        : `${track} div.mega-progress-bar-tiers div.mega-tier.unclaimed`).toArray();
}

export function findTierClaimButton(tier: HTMLElement): HTMLElement {
    return $("button[rel='claim']", tier)[0];
}

export function hasUnclaimedRewards(): boolean {
    return $(UNCLAIMED_TWO_ROW_TIER + ', ' + UNCLAIMED_TIER).length > 0;
}

// One selector for the tiers of mega and non-mega events alike. Claiming
// reads mega tiers through a different one (.mega-progress-bar-section ...);
// whether hiding should follow it is unverified, and without evidence it is
// left as it is.
export function findShownTiers(): HTMLElement[] {
    const tierQuery = ".mega-progress-bar-tiers .mega-tier-container";
    return $(tierQuery + ':not([style*="display:none"]):not([style*="display: none"])').toArray();
}

export function hasShownClaimedHalf(tier: HTMLElement): boolean {
    // TODO ".paid-claimed .slot"
    return $('.claimed:not([style*="display:none"]):not([style*="display: none"])', tier).length >= 1;
}

export function hasProgressBarSection(): boolean {
    return $('.seasonal-progress-bar-section, .mega-progress-bar-section').length > 0;
}

export function countBarRewards(): number {
    return $('.mega-tier.unclaimed, .free-slot:not(.claimed)').length;
}

export function findProgressBar(): JQuery<HTMLElement> {
    return $('.seasonal-progress-bar-current, .mega-progress-bar');
}

/** The column with the girls to win. */
export function findGirlsRewardContainer(): JQuery<HTMLElement> {
    return $('.girls-reward-container');
}

export function findBottomContainer(): JQuery<HTMLElement> {
    return $('#home_tab_container .bottom-container');
}

export function findClaimButtons(): JQuery<HTMLElement> {
    return $('button[rel="claim"]');
}

export function findTopRankTab(): JQuery<HTMLElement> {
    return $('#mega-event-tabs #top_ranking_tab');
}

export function findEventRankTab(): JQuery<HTMLElement> {
    return $('#mega-event-tabs #event_ranking_tab');
}

export function findCardsTab(): JQuery<HTMLElement> {
    return $('#mega-event-tabs #cards_tab');
}

export function findFreeCardButtons(): JQuery<HTMLElement> {
    return $('#cards_tab_container .free-card:not([disabled])');
}

export function hasGirlMileStones(): boolean {
    return $('.HHGirlMilestone').length > 0;
}

/** The points of the player towards the girls, null when the page does not show them. */
export function readPlayerPointsText(): string | null {
    const points = $('.player-shards .mega-event-currency');
    return points.length > 0 ? points.text() : null;
}

export function findGirlShardSlots(): HTMLElement[] {
    return $('#home_tab_container .bottom-container .slot.slot_girl_shards').toArray();
}

/** The points at which the tier of a slot is reached. */
export function readMileStoneText(slot: HTMLElement): string {
    return $('.tier-level p', $(slot).parents('.mega-tier-container')).text();
}
