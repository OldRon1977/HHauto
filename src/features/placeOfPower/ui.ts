// ui.ts -- the compact list of places and the number on each place.

import { findPlaces, hasPlaceIdLabels } from "../../game/placeOfPowerPage";
import { compactViewEnabled } from "./state";

export function showPlaceIds(): void {
    if (hasPlaceIdLabels()) return;
    findPlaces().each(function () {
        $(this).prepend('<div class="HHPopIDs">' + $(this).attr('pop_id') + '</div>');
    });
}

export function addStyles(): void {
    if (!compactViewEnabled.read()) return;
    const popPagePath = '#pop #pop_info .pop_list';
    const popBtnPath = popPagePath + ' .pop-action-btn';
    const popContainerPath = popPagePath + ' .pop_list_scrolling_area .pop_thumb_container';

    GM_addStyle(popBtnPath + ' .pop-auto-assign-all, ' + popBtnPath + ' .pop-claim-all {'
        + 'min-width: auto !important;'
        + 'height: 26px;'
        + 'flex-direction: inherit;'
        + 'column-gap: 12px;'
        + 'display: inline-flex;'
    + '}');
    GM_addStyle(popBtnPath + ' .battle-action-button .action-cost {'
        + 'width:auto;'
    + '}');
    GM_addStyle(popBtnPath + ' .pop-claim-all .action-cost {'
        + 'display: flex;'
    + '}');
    GM_addStyle(popBtnPath + ' .pop-claim-all .action-cost .hc-cost {'
        + 'display: flex;'
        + 'align-items: center;'
    + '}');

    GM_addStyle(popContainerPath + ' {'
        + 'margin:2px;'
        + 'width: 135px;'
        + 'min-height: 130px;'
    + '}');
    GM_addStyle(popContainerPath + ' .pop_thumb > button {'
        + 'width: 128px;'
        + 'height: 25px;'
    + '}');
    GM_addStyle(popContainerPath + ' .pop_thumb > .pop_thumb_title {'
        + 'display: none;'
    + '}');
    GM_addStyle(popContainerPath + ' .pop_thumb_expanded,' + popContainerPath + ' .pop_thumb_active {'
        + 'height: 130px;'
    + '}');
    GM_addStyle(popContainerPath + ' .pop_thumb img {'
        + 'width: 100%;'
        + 'height: auto;'
    + '}');
    GM_addStyle(popContainerPath + ' .pop_thumb > .pop_thumb_progress_bar {'
        + 'width: 128px;'
        + 'height: 30px;'
    + '}');
    GM_addStyle(popContainerPath + ' .pop_thumb > .pop_thumb_space {'
        + 'height: 30px;'
    + '}');
    GM_addStyle(popContainerPath + ' .pop_thumb > .pop_thumb_progress_bar .hh_bar > .backbar {'
        + 'width: 123px !important;'
    + '}');
}
