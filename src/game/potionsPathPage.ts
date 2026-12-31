// potionsPathPage.ts -- the elements of Path of Valor (path-of-valor.html) and
// Path of Glory (path-of-glory.html). The game draws both with the same markup
// (potions_paths.js); only the id of the container differs.

import { ConfigHelper } from "./ConfigHelper";

export type PotionsPathTab = "pov_tab_container" | "pog_tab_container";

/** Where the game says whether the pass is owned. The pass+ includes the pass. */
export const POTIONS_PATH_PASS = {
    globals: ['owned_passes.pass', 'owned_passes.passplus'],
    purchase: '.potions-paths-second-row .purchase-pass',
} as const;

/** The slots of the halves still to claim, inside one tier. */
export const POTIONS_PATH_HALVES = {
    free: ".free-slot:not(.claimed-slot) .slot,.free-slot:not(.claimed-slot) .shards_girl_ico",
    paid: ".paid-slots.paid-unclaimed .slot,.paid-slots.paid-unclaimed .shards_girl_ico",
} as const;

/** The countdown to the end of the path, null when the page has none. */
export function readTimeToEndText(tab: PotionsPathTab): string | null {
    const timer = $(`#${tab} > div.potions-paths-first-row .potions-paths-timer span[rel=expires]`);
    return timer.length > 0 ? timer.text() : null;
}

/** The tiers with a reward to claim. */
export function findTiersToClaim(tab: PotionsPathTab): HTMLElement[] {
    return $(`#${tab} div.potions-paths-second-row div.potions-paths-central-section div.potions-paths-tier.unclaimed`).toArray();
}

export function findTierClaimButton(tier: HTMLElement): HTMLElement {
    return $("button[rel='claim']", tier)[0];
}

/** The button that claims every reward at once. */
export function findClaimAllButtons(): JQuery<HTMLElement> {
    return $(ConfigHelper.getHHScriptVars("selectorClaimAllRewards"));
}

/** The tiers with a reward to claim, on whichever of the two pages is open. */
export function findOpenTiers(): HTMLElement[] {
    return $('.potions-paths-tiers-section .potions-paths-tier.unclaimed').toArray();
}

export function findShownTiers(): HTMLElement[] {
    return $('.potions-paths-tier:not([style*="display:none"]):not([style*="display: none"])').toArray();
}

export function countClaimedHalves(tier: HTMLElement): number {
    return $('.claimed-slot:not([style*="display:none"]):not([style*="display: none"])', tier).length;
}

export function scrollTiersToTop(): void {
    $('.potions-paths-progress-bar-section').first().scrollTop(0);
}

export function findFirstRow(): JQuery<HTMLElement> {
    return $('.potions-paths-first-row');
}
