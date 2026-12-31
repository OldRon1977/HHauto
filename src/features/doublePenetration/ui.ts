// ui.ts -- what the script adds to the Double Penetration tab.

import type { GetText } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import {
    DOUBLE_PENETRATION_HALVES, DOUBLE_PENETRATION_PASS, findChampionObjectiveButtons, findOpenTiers,
    findPotionsBar, findRecapTarget, hasClubChampionButton, hasUnclaimedRewards,
} from "../../game/doublePenetrationPage";
import { findById } from "../../game/elementById";
import { createClubChampionButton } from "../../mechanics/clubChampionButton";
import { countOpenRewards, showRewardsRecap } from "../../mechanics/rewardsRecap";
import { ownsPass } from "../../mechanics/rewardTrack";

const RECAP_ID = 'HHDpRewards';
const COLLECT_ALL_ID = 'dpCollectAll';

export function showRewardsBox(getText: GetText): void {
    try {
        if (findById(RECAP_ID).length > 0) return;
        const counts = countOpenRewards(findOpenTiers(), DOUBLE_PENETRATION_HALVES.free,
            ownsPass(DOUBLE_PENETRATION_PASS) ? DOUBLE_PENETRATION_HALVES.paid : "");
        showRewardsRecap(findRecapTarget(), RECAP_ID, counts, getText('rewardsToCollectTitle'));
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR in display DP rewards: ${message}`);
    }
}

export function showCollectAllButton(getText: GetText, getTooltip: GetText, onClick: () => void): void {
    if (!hasUnclaimedRewards() || findById(COLLECT_ALL_ID).length > 0) return;
    const button = $(`<button class="purple_button_L" style="padding:0px 5px" id="${COLLECT_ALL_ID}">${getText("collectAllButton")}</button>`);
    const divTooltip = $(`<div class="tooltipHH" style="position: absolute;top: 135px;width: 80px;font-size: small; z-index:5"><span class="tooltipHHtext">${getTooltip("collectAllButton")}</span></div>`);
    divTooltip.append(button);
    findPotionsBar().append(divTooltip);
    // On every click: a run can leave a tier open.
    button.on('click', () => {
        onClick();
    });
}

export function showClubChampionButtons(getText: GetText): void {
    GM_addStyle('#dp-content .left-container .objectives-container .hard-objective .nc-sub-panel div.buttons .redirect-buttons {flex-direction: column;}');
    for (const level of ["hard", "easy"] as const) {
        if (!hasClubChampionButton(level)) {
            findChampionObjectiveButtons(level).append(createClubChampionButton(getText("goToClubChampions")));
        }
    }
}
