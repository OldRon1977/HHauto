// haremSizeVisit.ts -- goes to the waifu page when the stored number of girls
// is too old. The page stores it anew (mechanics/haremSize.ts).
import { ConfigHelper } from "../game/ConfigHelper";
import { gotoPage } from "../game/PageNavigationService";
import { isHaremSizeOlderThan, readStoredHaremSize } from "../mechanics/haremSize";
import type { AppBlock } from "./AppBlock";

/**
 * Below the ten-girl gate the count is a decision -- the unlock conditions in
 * mechanics/featureGate.ts for the places of power and the Path of Attraction
 * read it -- and a young account crosses it in hours, while nothing else on the
 * script's path carries the girl list. Measured: the stored count held 3 for a
 * whole session while the account owned 13, and the weekly rhythm would have
 * kept both features shut for a week. Above the gate the number decides
 * nothing, so the weekly walk to the waifu page stands.
 */
function isCountOutdated(): boolean {
    const isBelowGate = readStoredHaremSize() < ConfigHelper.getHHScriptVars("HaremSizeGate");
    return isHaremSizeOlderThan(ConfigHelper.getHHScriptVars(
        isBelowGate ? "HaremSizeGateExpirationSecs" : "HaremMaxSizeExpirationSecs"));
}

// Both pages list the girls and store the number themselves.
const isCountingPage = (page: string): boolean =>
    ["pagesIDWaifu", "pagesIDEditTeam"].some((pageId) => ConfigHelper.getHHScriptVars(pageId) === page);

export const haremSizeVisit: AppBlock = {
    id: "handleHaremSize",
    minIntervalMs: 5_000,
    action: "gotoWaifu",
    requiresAutoLoop: true,
    isReady: ({ busy, currentPage, lastActionPerformed }) =>
        !busy && lastActionPerformed === "none" && !isCountingPage(currentPage) && isCountOutdated(),
    execute: (context) => {
        context.busy = gotoPage(ConfigHelper.getHHScriptVars("pagesIDWaifu"));
    },
};
