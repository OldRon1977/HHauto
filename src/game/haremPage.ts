// haremPage.ts -- the elements and the girls of the harem page (characters.html).

import { getHHVars } from "./gameVars";
import type { KKHaremGirl } from "./types/KKHaremGirl";

/** A girl of the salary manager of the page. */
interface ManagedGirl {
    gId: number | string;
    gData: { shards: number };
}

/** The id of the girl whose panel is open; undefined without one. */
export function readOpenedGirlId(): string | undefined {
    return $('#harem_right .opened').attr('girl'); // unsafeWindow.harem.preselectedGirlId
}

export function isOpenedGirlOwned(): boolean {
    return (readOpenedGirlId() || '') !== '' && $('#harem_right .opened .avatar-box:visible').length > 0;
}

export function findGirlPanelMiddle(): JQuery<HTMLElement> {
    return $('#harem_right .middle_part');
}

export function findOpenedGirlMiddle(): JQuery<HTMLElement> {
    return $('#harem_right .opened .middle_part');
}

export function findOpenedGirlAvatar(): JQuery<HTMLElement> {
    return $('#harem_right .opened .avatar');
}

/** The side of the page with the list of the girls. */
export function findGirlListSide(): JQuery<HTMLElement> {
    return $('#harem_left');
}

export function findHaremSection(): JQuery<HTMLElement> {
    return $("#contains_all section");
}

/** Whether the script has put the images of a missing girl on the page. */
export function hasMissingGirlImages(): boolean {
    return $('.hhava').length > 0;
}

/** The girl as the page knows her; null when the page has no list. */
export function readKnownGirl(girlId: number): KKHaremGirl | null {
    const girls = getHHVars('girlsDataList') as Record<string, KKHaremGirl> | null;
    if (girls === null) return null;
    return Object.values(girls).find((girl) => Number(girl.id_girl) === Number(girlId)) as KKHaremGirl;
}

/** The ids of the owned girls in the list the player has filtered. */
export function readFilteredGirlIds(): string[] {
    const girlIds: string[] = [];
    const girlListDisplayed = getHHVars("shared.GirlSalaryManager.girlsMap") as Record<string, ManagedGirl> | null;
    const girlsListLoaded = getHHVars("girlsDataList") as Record<string, { shards: number; id_girl: number | string }> | null;
    const girlsListSec = getHHVars("shared.GirlSalaryManager.girlsListSec") as ManagedGirl[] | null;

    // An empty girlsMap still wins: it is what the filter has left.
    if (girlListDisplayed) {
        Object.values(girlListDisplayed).forEach((girl) => {
            if (girl.gData.shards >= 100) girlIds.push("" + girl.gId);
        });
    }
    else if (girlsListLoaded) {
        Object.values(girlsListLoaded).forEach((girl) => {
            if (girl.shards >= 100) girlIds.push("" + girl.id_girl);
        });
    }
    else if (girlsListSec && girlsListSec.length > 0) {
        girlsListSec.forEach((girl) => {
            if (girl.gData.shards >= 100) girlIds.push("" + girl.gId);
        });
    }
    return girlIds;
}
