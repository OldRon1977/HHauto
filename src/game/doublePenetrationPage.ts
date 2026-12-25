// doublePenetrationPage.ts -- the elements of the Double Penetration tab of
// the event page (event.html).

import { ConfigHelper } from "./ConfigHelper";

/**
 * Where the game says whether the pass is owned. Double Penetration has no
 * global of its own in the game's script that could be checked, so only its
 * blocker decides. The blocker is a class; no element carries it as an id.
 */
export const DOUBLE_PENETRATION_PASS = {
    globals: [] as string[],
    purchase: '#dp-content .nc-poa-tape-blocker',
} as const;

/**
 * The slots of the two halves, inside one tier. The pass half still needs
 * ownsPass() on top. The claimed-state classes of the event are not in any
 * script the game served while no Double Penetration event ran, so the halves
 * carry no state filter.
 */
export const DOUBLE_PENETRATION_HALVES = {
    free: ".free-slot .slot,.free-slot .slot_girl_shards",
    paid: ".paid-slot .slot,.paid-slot .slot_girl_shards",
} as const;

/** Whether the address names a Double Penetration tab. */
export function isDoublePenetrationAddress(): boolean {
    return window.location.search.includes("tab=" + ConfigHelper.getHHScriptVars('doublePenetrationEventIDReg'));
}

/** The tiers with a claim button on show. */
export function findTiersToClaim(): HTMLElement[] {
    return $("#dp-content .tiers-container .player-progression-container .tier-container:has(button.display-block)").toArray();
}

export function findTierClaimButton(tier: HTMLElement): HTMLElement {
    return $("button[rel='reward-claim']", tier)[0];
}

/** The tiers with a reward to claim, as the recap counts them. */
export function findOpenTiers(): HTMLElement[] {
    return $('#dp-content .tier-container:has(.tier-level button[rel="reward-claim"]:visible)').toArray();
}

export function hasUnclaimedRewards(): boolean {
    return $(".tier-container button.purple_button_L:visible").length > 0;
}

export function findRecapTarget(): JQuery<HTMLElement> {
    return $('#dp-content .right-container');
}

/** Where the "Collect all" button goes. */
export function findPotionsBar(): JQuery<HTMLElement> {
    return $('#dp-content .tiers-container .player-potions');
}

export type ObjectiveLevel = "hard" | "easy";

export function hasClubChampionButton(level: ObjectiveLevel): boolean {
    return $(`.${level}-objective .hh-club-poa`).length > 0;
}

/** The buttons of the objective of that level that asks for champions. */
export function findChampionObjectiveButtons(level: ObjectiveLevel): JQuery<HTMLElement> {
    return $(`.${level}-objective .redirect-buttons:has(button[data-href="/champions-map.html"])`);
}
