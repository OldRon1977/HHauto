// pantheonPage.ts -- the elements of the pantheon (pantheon.html) and of a
// temple's pre-battle page (pantheon-pre-battle.html?id_opponent=...).

import { queryStringGetParam } from "./UrlHelper";

/** The temple the pantheon's fight button leads to, null without a button or when its link names none. */
export function readNextTempleId(): string | null {
    const button = $("#pantheon_tab_container .bottom-container .blue_button_L.pantheon-pre-battle-btn");
    const url = new URL(button.attr("href") || "", window.location.origin);
    return queryStringGetParam(url.search, "id_opponent");
}

/** The temple of the pre-battle page. */
export function readChosenTempleId(): string | null {
    return queryStringGetParam(window.location.search, "id_opponent");
}

export function findFightButton(templeId: string | null): JQuery<HTMLElement> {
    return $("#pre-battle .battle-buttons .green_button_L.battle-action-button.pantheon-single-battle-button"
        + `[data-pantheon-id='${templeId}']`);
}
