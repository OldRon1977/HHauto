// infoPanel.ts -- the panel over the game that shows what the script is doing:
// its place, its settings and what a click on it does. What stands in it comes
// from app/infoPanel.ts, because ui/ does not know the features.
//
// It is small until the mouse is over it. A double-click switches the script
// on and off.
import { logHHAuto } from "../core/log/log";
import { masterEnabled } from "../core/scheduler/autoLoopSwitch";
import { reactivateBlock } from "../core/scheduler/blockState";
import { defineState } from "../core/state/defineState";
import { booleanType } from "../core/state/stateTypes";
import { ConfigHelper } from "../game/ConfigHelper";
import { getPage } from "../game/PageHelper";

const PANEL_ID = "pInfo";

export const infoPanelEnabled = defineState({
    key: "Setting_showInfo",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

/** Only the home page has room on the left. */
export const infoPanelOnLeftEnabled = defineState({
    key: "Setting_showInfoLeft",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

const isHomePage = () => getPage() === ConfigHelper.getHHScriptVars("pagesIDHome");

export function addInfoPanel(): void {
    const panel = $(`<div id="${PANEL_ID}" ></div>`);
    panel.on("dblclick", toggleMaster);
    // Delegated, so that it survives the new content of every tick.
    panel.on("click", "[data-reactivate-block]", function (event) {
        event.stopPropagation();
        const blockId = $(this).attr("data-reactivate-block");
        if (blockId) reactivateBlock(blockId);
    });
    addPanelStyle();
    $("#contains_all").append(panel);
}

/** The switch in the menu counts, also when it is not stored yet. */
function toggleMaster(): void {
    const masterSwitch = <HTMLInputElement>document.getElementById("master");
    const isOn = !masterSwitch.checked;
    masterEnabled.write(isOn);
    masterSwitch.checked = isOn;
}

function addPanelStyle(): void {
    if (isHomePage()) {
        GM_addStyle('#pInfo:hover {max-height : none} #pInfo { max-height : 460px} @media only screen and (max-width: 1025px) {#pInfo { ;top:17% }}');
        return;
    }
    GM_addStyle(''
        + '#pInfo:hover {'
        + '   padding-top : 22px;'
        + '   height : auto;'
        + '   left : auto;'
        + '}'
        + '#pInfo {'
        + '   left : auto;'
        + '   top : 8%;'
        + '   z-index : 1000;'
        + '   height : 22px;'
        + '   padding-top : unset;'
        + '}'
        + '@media only screen and (max-width: 1025px) {'
        + '   #pInfo { top : 14%;}'
        + '   #pInfo.left { top : 14%;}'
        + '}');
}

/** Shows the panel with this content, or hides it when the player does not want it. */
export function updateInfoPanel(renderContent: () => string): void {
    const panel = document.getElementById(PANEL_ID);
    if (panel === null) {
        logHHAuto("ERROR pInfo element not found");
        return;
    }
    if (!infoPanelEnabled.read()) {
        panel.style.display = "none";
        return;
    }
    const content = renderContent();
    panel.style.display = "block";
    if (infoPanelOnLeftEnabled.read() && isHomePage()) panel.className = "left";
    panel.innerHTML = content;
}
