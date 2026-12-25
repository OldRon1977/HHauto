// potionsPath.ts -- what Path of Valor and Path of Glory do alike on their page.
//
// Used by: AutoLoopPageHandlers.ts

import { findById } from "../game/elementById";
import {
    countClaimedHalves, findFirstRow, findOpenTiers, findShownTiers,
    POTIONS_PATH_HALVES, POTIONS_PATH_PASS, scrollTiersToTop,
} from "../game/potionsPathPage";
import { countOpenRewards, showRewardsRecap } from "./rewardsRecap";
import { ownsPass } from "./rewardTrack";

const RECAP_ID = 'HHPovPogRewards';

/** Hides the tiers of which every half the player can claim is claimed. */
export function hideClaimedTiers(): void {
    const claimable = ownsPass(POTIONS_PATH_PASS) ? 2 : 1;
    const claimed = findShownTiers().filter(tier => countClaimedHalves(tier) >= claimable);
    if (claimed.length === 0) return;
    for (const tier of claimed) tier.style.display = "none";
    scrollTiersToTop();
}

export function showPotionsPathRecap(title: string): void {
    if (findById(RECAP_ID).length > 0) return;
    const counts = countOpenRewards(findOpenTiers(), POTIONS_PATH_HALVES.free,
        ownsPass(POTIONS_PATH_PASS) ? POTIONS_PATH_HALVES.paid : "");
    showRewardsRecap(findFirstRow(), RECAP_ID, counts, title);
}
