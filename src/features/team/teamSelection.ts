// teamSelection.ts -- the button "Team optimization" on the edit-team page. It
// opens the popup (selectionPopup.ts).

import { findById } from "../../game/elementById";
import { addToEditTeamPage } from "../../game/teamPage";
import { openTeamSelection, type TeamSelectionPorts } from "./selectionPopup";

const BUTTON_ID = "hhTeamSelectionOpen";

const BUTTON_STYLE = '#hhTeamWorkflow{position:absolute;left:60%;top:100px;z-index:10;width:84px;}'
    + '#hhTeamWorkflow .tooltipHH{width:100%;margin:0;padding:0;}'
    + '#hhTeamWorkflow .myButton{display:flex;align-items:center;justify-content:center;'
    + 'box-sizing:border-box;width:100%;height:44px;margin:0;padding:2px 4px;'
    + 'font-size:11px;line-height:13px;text-align:center;overflow:hidden;}';

/** Runs on every tick; adds the button when it is not there. */
export function showSelectionButton(ports: TeamSelectionPorts): void {
    if (findById(BUTTON_ID).length > 0) return;
    GM_addStyle(BUTTON_STYLE);
    addToEditTeamPage('<div id="hhTeamWorkflow"><div class="tooltipHH">'
        + `<span class="tooltipHHtext">${ports.getTooltip("teamSelOpen")}</span>`
        + `<label class="myButton" id="${BUTTON_ID}">${ports.getText("teamSelOpen")}</label>`
        + '</div></div>');
    findById(BUTTON_ID).on("click", () => { openTeamSelection(ports); });
}
