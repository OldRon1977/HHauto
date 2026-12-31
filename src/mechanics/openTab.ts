// openTab.ts
//
// Opening a tab of the game and waiting for its data.
//
// Used by: features/girlPage

import { logHHAuto } from "../core/log/log";
import { waitFor } from "./waitFor";

/**
 * Open a tab of the game and wait until it shows its data: click it unless it
 * is shown, then wait up to `timeoutMs` for `isLoaded`. False, with a log
 * line, when the data does not arrive.
 *
 * The game loads a tab's content with a request of its own on activation and
 * asks again on every activation until the first answer is in. Measured on
 * the girl page (#1915): a click on a tab that is shown but still loading
 * made the game render its data twice. So a shown tab is not clicked again,
 * and the wait is for the rendered data, not for a pause. What follows once
 * the data is there stays with the caller. Places that open tabs differently,
 * and why: docs/reference/mechanics-catalogue.md, section 4.
 */
export async function openTab(
    label: string,
    isShown: () => boolean,
    click: () => void,
    isLoaded: () => boolean,
    timeoutMs: number,
): Promise<boolean> {
    if (!isShown()) click();
    const loaded = await waitFor(isLoaded, timeoutMs);
    if (!loaded) {
        logHHAuto(`Tab ${label} still loading after ${timeoutMs}ms`);
        return false;
    }
    return true;
}
