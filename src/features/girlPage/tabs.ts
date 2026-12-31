// tabs.ts -- opens a tab of the girl's page and waits for what the game loads into it.

import { AJAX_IDLE_TIMEOUT_MS, waitForGameAnswer } from "../../game/ajaxTracker";
import { clickTab, isTabFilled, isTabShown } from "../../game/girlPage";
import { openTab as openGameTab } from "../../mechanics/openTab";

/** False when the data of the tab does not arrive. */
export async function openTab(tab: string): Promise<boolean> {
    const isLoaded = await openGameTab(tab,
        () => isTabShown(tab),
        () => clickTab(tab),
        () => isTabFilled(tab),
        AJAX_IDLE_TIMEOUT_MS);
    if (!isLoaded) return false;
    // Drawing also enables the buttons; let follow-up requests settle.
    await waitForGameAnswer();
    return true;
}
