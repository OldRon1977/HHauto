// homeTileTimer.ts -- the time left of an event, on its tile of the home page.
//
// Used by: potionsPath.ts, features/season

import { nowMs } from "../core/clock";
import { getTimer, setTimer } from "../core/timers/timers";
import { findById } from "../game/elementById";
import { findTileLabel } from "../game/homePage";
import { getTimeLeft } from "./timeLeft";

/** The badges whose style is on the page. */
const styledBadges = new Set<string>();

export interface HomeTileTimer {
    /** The rel attribute of the tile. */
    tile: string;
    /** The id of the badge this puts on the tile. */
    badgeId: string;
    /** An element with this id already shows the time; while it is there, the badge stays away. */
    otherBadgeId: string;
    timer: string;
    /**
     * The stored end of the event, for a page load on which the timer is
     * missing. In SECONDS since 1970, not in ms: anything else sets a wildly
     * wrong timer. Left out where no end is stored.
     */
    readEndAtSeconds?: () => number | undefined;
}

/** Shows the time left on the tile. Without a timer, sets it from the stored end; the next call shows it. */
export function showTimeLeftOnHomeTile({ tile, badgeId, otherBadgeId, timer, readEndAtSeconds }: HomeTileTimer): void {
    if (getTimer(timer) === -1) {
        const endAtSeconds = readEndAtSeconds?.();
        if (endAtSeconds !== undefined) setTimer(timer, endAtSeconds - nowMs() / 1000);
        return;
    }
    if (findById(otherBadgeId).length > 0) {
        findById(badgeId).remove();
        return;
    }
    if (findById(badgeId).length === 0) {
        findTileLabel(tile).prepend(`<span id="${badgeId}"></span>`);
        if (!styledBadges.has(badgeId)) {
            styledBadges.add(badgeId);
            GM_addStyle(`#${badgeId}{position: absolute;top: 26px;left: 30px;width: 100px;font-size: .6rem ;z-index: 1;}`);
        }
    }
    // Still missing when the home page has no such tile, because the event is
    // not running or the game has removed it.
    const badge = findById(badgeId).get(0);
    if (badge) badge.innerText = getTimeLeft(timer);
}
