// ui.ts -- the link to the sheet in the game's blessings popup.

import type { GetText } from "../../core/feature/defineFeature";
import { findBlessingsPopup, hasBdsmppSheetLink, onBlessingsLoaded } from "../../game/blessingsPopup";
import { ConfigHelper } from "../../game/ConfigHelper";
import { afterRedraw } from "../../mechanics/afterRedraw";

const LINK_CLASS = "hhauto-spreadsheet-link";
/** The game builds the popup after the answer. */
const POPUP_BUILD_MS = 200;

// Once per page load; a reload starts this file anew.
let isStarted = false;

/** Decided on the first call of a page load: a link of BDSMPP that is there by then keeps the feature out. */
export function addSheetLinkOnce(getText: GetText): void {
    if (isStarted) return;
    isStarted = true;
    if (!isLinkMissing()) return;
    onBlessingsLoaded(() => { afterRedraw(() => addSheetLink(getText), POPUP_BUILD_MS); });
    GM_addStyle(`.${LINK_CLASS} {position: absolute; top: 5px; right: 60px;}`);
    GM_addStyle(`.${LINK_CLASS} .nav_grid_icn {display: inline-block;}`);
}

function isLinkMissing(): boolean {
    return ConfigHelper.getHHScriptVars("isEnabledSpreadsheets", false)
        && !hasBdsmppSheetLink()
        && findBlessingsPopup().find(`.${LINK_CLASS}`).length === 0;
}

function addSheetLink(getText: GetText): void {
    if (!isLinkMissing()) return;
    const address = ConfigHelper.getHHScriptVars("spreadsheet");
    if (!address) return;
    findBlessingsPopup().append(
        `<a class="${LINK_CLASS}" target="_blank" href="${address}">`
        + `<span class="nav_grid_icn"></span><span>${getText("spreadsheet")}</span></a>`);
}
