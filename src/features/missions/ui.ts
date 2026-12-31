// ui.ts -- the compact list of missions.

import { removeMissionsAdHeight } from "../../game/missionsPage";
import { compactMissionsEnabled } from "./state";

export function addStyles(): void {
    removeMissionsAdHeight();
    if (!compactMissionsEnabled.read()) return;
    GM_addStyle('#missions .missions_wrap  {'
        + 'display:flex;'
        + 'flex-wrap: wrap;'
        + 'align-content: baseline;'
    + '}');
    const mission = '#missions .missions_wrap .mission_object.mission_entry';
    GM_addStyle(mission + ' {'
        + 'height: 56px;'
        + 'margin-right:3px;'
        + 'width: 49%;'
    + '}');
    GM_addStyle(mission + ' .mission_reward {'
        + 'width: 110px;'
        + 'padding-left: 5px;'
        + 'padding-top: 5px;'
    + '}');
    GM_addStyle(mission + ' .mission_image {'
        + 'height: 50px;'
        + 'width: 50px;'
        + 'margin-top: 0;'
    + '}');
    GM_addStyle(mission + ' .mission_details {'
        + 'display:none;'
    + '}');
    GM_addStyle(mission + ' .mission_button {'
        + 'display:flex;'
        + 'flex-direction:inherit;'
        + 'width:245px;'
    + '}');
    GM_addStyle(mission + ' .mission_button .duration {'
        + 'top:5px;'
        + 'left:5px;'
        + 'width: auto;'
    + '}');
    GM_addStyle(mission + ' .mission_button button {'
        + 'margin:0;'
    + '}');
    GM_addStyle(mission + ' .mission_button button[rel="finish"] {'
        + 'height: 50px;'
        + 'top:0;'
        + 'left: 2rem;'
        + 'padding: 4px 4px;'
    + '}');
    GM_addStyle(mission + ' .mission_button button[rel="claim"] {'
        + 'left:0;'
    + '}');
    GM_addStyle(mission + ' .mission_button .hh_bar {'
        + 'left:5px;'
    + '}');
}
