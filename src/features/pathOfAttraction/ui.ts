// ui.ts -- what the script adds to the Path of Attraction tab, and what it
// hides there and on the event's page of its own.

import type { GetText } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import { getPage } from "../../game/PageHelper";
import {
    findChampionObjectiveButtons, findCompletedObjectives, findContent, findRecapTarget, findShownTiers,
    findTiers, hasClubChampionButton, hasLockedPassBlock, hasUnclaimedRewards, isPathOfAttractionAddress,
    PATH_OF_ATTRACTION_OPEN_SLOTS, PATH_OF_ATTRACTION_PASS, readNumberOfClaimedInTier,
    readNumberOfPickedRewards, scrollBackByWidth,
} from "../../game/pathOfAttractionPage";
import { createClubChampionButton } from "../../mechanics/clubChampionButton";
import { countOpenRewards, showRewardsRecap } from "../../mechanics/rewardsRecap";
import { ownsPass } from "../../mechanics/rewardTrack";

const RECAP_ID = 'HHPoaRewards';
const COLLECT_ALL_ID = 'PoaCollectAll';

/** On the page of its own: an objective goes once all its rewards are picked. */
function hideClaimedObjectives(): void {
    const objectives = findCompletedObjectives();
    if (objectives.length === 0) return;
    const lengthNeeded = hasLockedPassBlock() ? 1 : 2;
    for (let i = objectives.length - 1; i >= 0; i--) {
        if (readNumberOfPickedRewards(objectives[i]) === lengthNeeded) {
            objectives[i].style.display = "none";
        }
    }
}

/** On the tab: a tier goes once every half the player can claim is claimed. */
function hideClaimedTiers(): void {
    const tiers = findShownTiers();
    const nbReward = ownsPass(PATH_OF_ATTRACTION_PASS) ? 2 : 1;
    for (let i = tiers.length - 1; i >= 0; i--) {
        if (readNumberOfClaimedInTier(tiers[i]) >= nbReward) {
            scrollBackByWidth(tiers[i]);
            tiers[i].style.display = "none";
        }
    }
}

export function hideClaimedRewards(): void {
    if (getPage() === ConfigHelper.getHHScriptVars("pagesIDPoA")) {
        hideClaimedObjectives();
    } else if (isPathOfAttractionAddress()) {
        hideClaimedTiers();
    }
}

export function showRewardsBox(getText: GetText): void {
    try {
        if (findById(RECAP_ID).length > 0) return;
        const counts = countOpenRewards(findTiers(), PATH_OF_ATTRACTION_OPEN_SLOTS.free,
            ownsPass(PATH_OF_ATTRACTION_PASS) ? PATH_OF_ATTRACTION_OPEN_SLOTS.paid : "");
        showRewardsRecap(findRecapTarget(), RECAP_ID, counts, getText('rewardsToCollectTitle'));
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR in display POA rewards: ${message}`);
    }
}

export function showCollectAllButton(getText: GetText, getTooltip: GetText, onClick: () => void): void {
    if (!hasUnclaimedRewards() || findById(COLLECT_ALL_ID).length > 0) return;
    const button = $(`<button class="purple_button_L" style="padding:0px 5px" id="${COLLECT_ALL_ID}">${getText("collectAllButton")}</button>`);
    const divTooltip = $(`<div class="tooltipHH" style="position: absolute;top: -30px;left: 730px;width: 110px;font-size: small; z-index:5"><span class="tooltipHHtext">${getTooltip("collectAllButton")}</span></div>`);
    divTooltip.append(button);
    findContent().append(divTooltip);
    button.one('click', () => {
        onClick();
    });
}

export function showClubChampionButtons(getText: GetText): void {
    if (!hasClubChampionButton()) {
        findChampionObjectiveButtons().append(createClubChampionButton(getText("goToClubChampions")));
    }
}
