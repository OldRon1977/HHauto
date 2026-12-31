// workPauseNotice.ts -- the red notice on top of every page the work pause
// holds: whose work it waits for, how long it still waits, and the button that
// ends it (app/workPause.ts).

import type { WorkZone } from "../core/feature/WorkPauseControl";
import { getTextForUI } from "./i18n/getTextForUI";

/** The zone is named like the button that opened it. */
const ZONE_LABEL_ID: Record<WorkZone, string> = { team: "teamSelOpen", gear: "HHGearMenu" };

let areStylesAdded = false;

function addStyles(): void {
    if (areStylesAdded) return;
    areStylesAdded = true;
    // Red, so it is seen over any page: the same red the team popup
    // uses for a warning, with white text (contrast about 6.5:1).
    GM_addStyle('#hhWorkPause{position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:6000;'
        + 'display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;'
        + 'max-width:calc(100vw - 32px);box-sizing:border-box;padding:5px 12px;border-radius:6px;'
        + 'background:#b3261e;border:1px solid #ffd2cc;box-shadow:0 2px 8px rgba(0,0,0,0.5);'
        + 'color:#fff;font-size:13px;font-weight:600;}'
        + '#hhWorkPause .myButton{margin:0;padding:2px 10px;font-size:12px;font-weight:normal;}');
}

/** Shows the notice, or brings the one on the page up to date. */
export function showWorkPauseNotice(zone: WorkZone, remainingMs: number, onResume: () => void): void {
    if (document.getElementById('hhWorkPause') === null) {
        addStyles();
        $('body').append(`<div id="hhWorkPause"><span class="hhWorkPauseText"></span>`
            + `<label class="myButton" id="hhWorkPauseResume">${getTextForUI('workPauseResume', 'elementText')}</label></div>`);
        $('#hhWorkPauseResume').on('click', () => { onResume(); });
    }
    const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
    $('#hhWorkPause .hhWorkPauseText').text(getTextForUI('workPause', 'elementText')
        .replace('{what}', getTextForUI(ZONE_LABEL_ID[zone], 'elementText'))
        .replace('{minutes}', String(minutes)));
}

export function removeWorkPauseNotice(): void {
    $('#hhWorkPause').remove();
}
