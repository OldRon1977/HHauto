// ui.ts -- what the script changes on the seasonal event page.

import { callItOnce } from "../../core/callItOnce";
import type { GetText } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import {
    countBarRewards, findBottomContainer, findClaimButtons, findGirlShardSlots, findGirlsRewardContainer,
    findOpenTiers, findProgressBar, findShownTiers, hasGirlMileStones, hasProgressBarSection,
    hasShownClaimedHalf, hasUnclaimedRewards, isTwoRowTrack, readMileStoneText, readPlayerPointsText,
    SEASONAL_HALVES,
} from "../../game/seasonalPage";
import { afterRedraw } from "../../mechanics/afterRedraw";
import { countOpenRewards, RewardCounts, showRewardsRecap } from "../../mechanics/rewardsRecap";
import { isPassOwned } from "./read";

const RECAP_ID = 'HHSeasonalRewards';
const COLLECT_ALL_ID = 'SeasonalCollectAll';
const HOME_TAB = '.mega-event-panel .mega-event-container .tabs-section #home_tab_container';

/** Hides the claimed tiers and shortens the progress bar to what is left. */
export function hideClaimedRewards(): void {
    const claimed = findShownTiers().filter(hasShownClaimedHalf);
    if (claimed.length === 0) return;
    for (const tier of claimed) tier.style.display = "none";

    if (hasProgressBarSection()) {
        const width_px = 152.1;
        const start_px = 101;
        const scroll_width_hidden = Math.floor(start_px + (countBarRewards() - 1) * width_px);
        findProgressBar().css('width', scroll_width_hidden + 'px');
    }
}

/** The rewards still to claim on the track. */
export function countRewards(): RewardCounts {
    if (!isTwoRowTrack()) return countOpenRewards(findOpenTiers(false), ".slot", "");
    return countOpenRewards(findOpenTiers(true), SEASONAL_HALVES.free, isPassOwned() ? SEASONAL_HALVES.paid : "");
}

export function showRewardsBox(getText: GetText): void {
    if (findById(RECAP_ID).length > 0) return;
    let counts: RewardCounts = { all: 0 };
    try {
        const counted = countRewards();
        logHHAuto("Rewards seasonal event:", JSON.stringify(counted));
        if (counted.all > 0) {
            for (let i = 0; i < 4; i++) {
                // move video down
                GM_addStyle(`${HOME_TAB} .middle-container .lse-container-${i} { z-index:3;}`);
            }
        }
        counts = counted;
    } catch (err) {
        logHHAuto("ERROR:", (err as Error).message);
    }
    showRewardsRecap(findGirlsRewardContainer(), RECAP_ID, counts, getText('rewardsToCollectTitle'));
}

export function showCollectAllButton(getText: GetText, getTooltip: GetText, onClick: () => void): void {
    if (!hasUnclaimedRewards() || findById(COLLECT_ALL_ID).length > 0) return;
    const button = $(`<button class="purple_button_L" id="${COLLECT_ALL_ID}">${getText("collectAllButton")}</button>`);
    const divTooltip = $(`<div class="tooltipHH" style="position: absolute;top: 260px;width: 110px;font-size: small;"><span class="tooltipHHtext">${getTooltip("collectAllButton")}</span></div>`);
    divTooltip.append(button);
    findBottomContainer().append(divTooltip);
    button.one('click', () => {
        onClick();
    });

    findClaimButtons().on('click', () => {
        // Wait 1s to let the reward popup open and then check if there is still unclaimed rewards, if not remove the collect all button and tooltip
        afterRedraw(() => {
            if (!hasUnclaimedRewards()) {
                findById(COLLECT_ALL_ID).remove();
                divTooltip.remove();
            }
        }, 1000);
    });
}

export function removeCollectAllButtonIfNeeded(): void {
    // Removes the collect-all button once nothing is left to claim -- after
    // a collect-all run of the script as well, where no claim click of the
    // user fires showCollectAllButton's own check.
    if (!hasUnclaimedRewards() && findById(COLLECT_ALL_ID).length > 0) {
        findById(COLLECT_ALL_ID).parent('.tooltipHH').remove();
        findById(COLLECT_ALL_ID).remove();
    }
}

/** The styles stay, so only the first call of a page load adds them. */
export const addPageStyles = callItOnce(() => {
    const tiers = `${HOME_TAB} .bottom-container .right-part-container .mega-tiers-section .mega-progress-bar-section .mega-progress-bar-tiers`;
    GM_addStyle(`${tiers}.double-mega-event .mega-tier-container {
                width: 77px;}`
    );

    GM_addStyle(`${tiers} .double-tier .mega-tier {
                margin: 1rem 0 0;}`
    );
});

// Not called: the markup of the milestones does not fit the current event
// page.
export function showGirlMileStones(): void {
    if (hasGirlMileStones()) return;
    const pointsText = readPlayerPointsText();
    if (pointsText === null) {
        logHHAuto("ERROR: Can't find player points");
    }
    const playerPoints = pointsText === null ? 0 : Number(pointsText);

    const girlContainer = findGirlsRewardContainer();

    findGirlShardSlots().forEach((girlSlot, index) => {
        const milestone = Number(readMileStoneText(girlSlot));
        if (milestone > 0) {
            girlContainer.append(createGirlMileStone(playerPoints, milestone, index + 1));
        }
    });
}

function createGirlMileStone(playerPoints: number, girlPointsTarget: number, girlIndex: number): JQuery<HTMLElement> {
    const greenTickHtml = '<img class="nc-claimed-reward-check" src="' + ConfigHelper.getHHScriptVars("baseImgPath") + '/clubs/ic_Tick.png">';
    const girlDiv = $('<div class="HHGirlMilestone girl-img-' + girlIndex + '"><div>Girl ' + girlIndex + ':' + playerPoints + '/' + girlPointsTarget + '</div></div>');
    if (playerPoints >= girlPointsTarget) {
        girlDiv.addClass('green');
        girlDiv.append($(greenTickHtml));
    }
    return girlDiv;
}
