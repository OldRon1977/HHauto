// blessingsPopup.ts -- the popup of the home page that names the blessings of
// the week.
import { onAjaxResponse } from "./ajax";

/** Calls back each time the page has got the blessings from the server. The popup is built after that. */
export function onBlessingsLoaded(callback: () => void): void {
    onAjaxResponse(/action=get_girls_blessings/i, callback);
}

/** Empty until the game has built the popup. */
export function findBlessingsPopup(): JQuery<HTMLElement> {
    return $("#blessings_popup .blessings_wrapper");
}

/** Whether the script BDSMPP has put its own link to the sheet on the page. */
export function hasBdsmppSheetLink(): boolean {
    return $(".script-blessing-spreadsheet-link").length > 0;
}
