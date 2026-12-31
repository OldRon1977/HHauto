// popup.ts -- the popup all gear tools report in.

import type { ScriptPopup } from "../../core/feature/ScriptPopup";

const POPUP_CLASS = "HHGearPreview";

let hasStyles = false;

/** Once per page load. Apart from the styles of the market button: Level-up
 *  gear opens the same popup on the team page. */
export function addPopupStyles(): void {
    if (hasStyles) return;
    hasStyles = true;
    // The popup sits on white (#HHAutoPopupGlobalPopup is
    // rgb(255,255,255), measured), so everything in here is dark on
    // light -- white borders would not show at all.
    GM_addStyle('#HHGearPreview{color:#000;}'
        + '#HHGearPreview h1,#HHGearPreview h2,#HHGearPreview h3,#HHGearPreview th{color:#000;}'
        + '#HHGearPreview table{width:100%;border-collapse:collapse;font-size:12px;}'
        + '#HHGearPreview th,#HHGearPreview td{padding:2px 6px;text-align:left;'
        + 'border-bottom:1px solid rgba(0,0,0,0.15);}'
        + '#HHGearPreview td.num{text-align:right;font-variant-numeric:tabular-nums;}');
}

export function openGearPopup(popup: Pick<ScriptPopup, "open">, title: string, html: string, maxWidthPx: number): void {
    popup.open(POPUP_CLASS, title,
        `<div id="HHGearPreview" style="padding:10px;max-width:${maxWidthPx}px;font-size:13px;">${html}</div>`);
}

export function showMessage(popup: Pick<ScriptPopup, "open">, title: string, html: string): void {
    openGearPopup(popup, title, html, 640);
}
