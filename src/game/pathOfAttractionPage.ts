// pathOfAttractionPage.ts -- the elements of the Path of Attraction tab of the
// event page (event.html) and of the page of its own (pagesIDPoA). A tier of
// the tab is a pair of a free and a pass half.

import { ConfigHelper } from "./ConfigHelper";
import { readRewardType } from "./rewardSlot";

/**
 * Where the game says whether the pass is owned. The global is read from the
 * game's script, not measured. The blocker is a class; no element carries it
 * as an id.
 */
export const PATH_OF_ATTRACTION_PASS = {
    globals: ['bonus_rewards_unlocked'],
    purchase: '.scroll-area.poa .nc-poa-tape-blocker',
} as const;

const PAIRS = "#nc-poa-tape-rewards .nc-poa-reward-pair";
const HALVES = {
    free: `${PAIRS} .nc-poa-free-reward`,
    paid: `${PAIRS} .nc-poa-locked-reward`,
} as const;

export type PathOfAttractionHalf = keyof typeof HALVES;

/** The open slots of the two halves, inside one tier. */
export const PATH_OF_ATTRACTION_OPEN_SLOTS = {
    free: ".nc-poa-free-reward.claimable .slot",
    paid: ".nc-poa-locked-reward.claimable .slot",
} as const;

export interface PathOfAttractionSlot {
    tier: number;
    type: string;
    slot: JQuery<HTMLElement>;
}

/** Whether the address names a Path of Attraction tab. */
export function isPathOfAttractionAddress(): boolean {
    return window.location.search.includes("tab=" + ConfigHelper.getHHScriptVars('poaEventIDReg'));
}

/** The text of the countdown, null on a page without the element. */
export function readEndText(): string | null {
    const timer = $('#events .nc-panel-header .event-timer span[rel=expires]');
    return timer.length > 0 ? timer.text() : null;
}

export function readNumberOfTiers(): number {
    return $(`${PAIRS} .nc-poa-step-indicator`).length;
}

export function findClaimableSlots(half: PathOfAttractionHalf): PathOfAttractionSlot[] {
    return $(`${HALVES[half]}.claimable`).toArray().map((container) => {
        const slot = $('.slot', container);
        return {
            tier: Number(container.getAttribute("data-nc-reward-id")),
            type: readRewardType(slot[0]),
            slot,
        };
    });
}

export function readNumberOfClaimed(half: PathOfAttractionHalf): number {
    return $(`${HALVES[half]}.claimed`).length;
}

/** Whether a slot of either half is claimable, with or without the pass. */
export function hasUnclaimedRewards(): boolean {
    return $(`${HALVES.free}.claimable, ${HALVES.paid}.claimable`).length > 0;
}

/** The collect button of the reward whose slot was clicked. */
export function findRewardButton(): JQuery<HTMLElement> {
    return $("#poa-content .objective .reward button.purple_button_L");
}

/** The strip the tiers scroll in. */
export function findTierTape(): JQuery<HTMLElement> {
    return $(".scroll-area.poa");
}

/** The tiers as the recap counts them. */
export function findTiers(): JQuery<HTMLElement> {
    return $('.nc-poa-reward-pair');
}

/** The tiers that are not hidden. */
export function findShownTiers(): HTMLElement[] {
    return $('.nc-poa-reward-pair:not([style*="display:none"]):not([style*="display: none"])').toArray();
}

export function readNumberOfClaimedInTier(tier: HTMLElement): number {
    return $(tier).find('.nc-poa-reward-container.claimed').length;
}

/** Scrolls the strip back by the width of a tier that is about to be hidden. */
export function scrollBackByWidth(tier: HTMLElement): void {
    $("#events .nc-panel-body .scroll-area")[0].scrollLeft -= tier.offsetWidth;
}

/** The completed objectives of the page of its own. */
export function findCompletedObjectives(): HTMLElement[] {
    return $('#path_of_attraction div.poa.container div.all-objectives .objective.completed').toArray();
}

export function readNumberOfPickedRewards(objective: HTMLElement): number {
    return $(objective).find('.picked-reward').length;
}

/** Whether the page of its own shows the pass rewards as locked. */
export function hasLockedPassBlock(): boolean {
    return $('.golden-block.locked').length > 0;
}

export function findRecapTarget(): JQuery<HTMLElement> {
    return $('#poa-content .girls');
}

/** Where the "Collect all" button goes. */
export function findContent(): JQuery<HTMLElement> {
    return $('#poa-content');
}

export function hasClubChampionButton(): boolean {
    return $(".hh-club-poa").length > 0;
}

/** The buttons of the objective that asks for champions. */
export function findChampionObjectiveButtons(): JQuery<HTMLElement> {
    return $('#poa-content .buttons:has(button[data-href="/champions-map.html"])');
}
