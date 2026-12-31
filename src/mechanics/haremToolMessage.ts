// haremToolMessage.ts -- the message a run of the harem tools shows on the page:
// what it gives, to whom, and about how long it still takes. Closing it ends the run.
//
// Used by: features/girlPage, features/haremList

import type { GetText } from "../core/feature/GetText";
import { logHHAuto } from "../core/log/log";
import { NumberHelper } from "../core/NumberHelper";
import { findById } from "../game/elementById";
import { findGirlPicture } from "../game/girlPage";
import { safeReload } from "../game/PageNavigationService";
import { endHaremToolRun } from "./haremToolRun";

const MESSAGE_ID = "popup_message_harem";

/** Above the earlier ones, which stay. `cost` is what the run has cost so far. */
export function showToolMessage(getText: GetText, action: string, text: string, seconds: number, cost = 0): void {
    const costLine = cost > 0 ? `<br>${getText("cost" + action)}: ${NumberHelper.nRounding(cost, 2, 0)}` : '';
    findGirlPicture().prepend(`<div id="${MESSAGE_ID}" class="HHpopup_message" name="${MESSAGE_ID}" style="" >`
        + `<a id="${MESSAGE_ID}_close" class="close">&times;</a>`
        + `${getText("give" + action)} : <br>${text} (${seconds}sec) ${costLine}</div>`);
    setTimeout(() => {
        findById(`${MESSAGE_ID}_close`).one("click", () => {
            endHaremToolRun();
            // Waits for the game's open requests instead of cutting them off.
            safeReload();
        });
    }, 200);
}

/** Takes the newest message away, and 1.5 seconds later one that is left. */
export function hideToolMessage(): void {
    removeNewest();
    if (findById(MESSAGE_ID).length > 0) setTimeout(removeNewest, 1500);
}

function removeNewest(): void {
    try {
        findById(MESSAGE_ID).remove();
    } catch {
        logHHAuto("Can't remove popup_message_harem");
    }
}
