// ui.ts -- the marks on the girls of the event page and on the event widgets
// of the home page.

import type { GetText } from "../../core/feature/defineFeature";
import { POWER_CALC_IMAGES } from "../../core/images";
import { countGirlTiles, findGirlTile, findOwnedTiles, hasGirlMark } from "../../game/eventPage";
import { findEventCountdown, hasCompletedEventMark } from "../../game/homePage";
import { readEventData } from "../../game/pageData";
import { readEventChampionGirls, readEventTrollGirls } from "../../mechanics/eventGirls";
import { readEventList } from "../../mechanics/eventRegistry";
import { hideOwnedGirlsEnabled } from "./state";

/** Marks the tile of a girl and puts it first. Returns the tile, empty when the page shows none. */
function markGirl(girlId: number, label: string, title?: string): JQuery<HTMLElement> {
    const tile = findGirlTile(girlId);
    if (tile.length === 0) return tile;
    tile.prepend(`<div class="HHEventPriority"${title === undefined ? "" : ` title="${title}"`}>${label}</div>`);
    tile.css("position", "relative");
    const container = tile.parent()[0];
    container.parentElement?.prepend(container);
    return tile;
}

/**
 * Every marked tile goes to the front, so the groups and the girls in them are
 * drawn from the least to the most important one.
 */
export function markGirls(getText: GetText): void {
    if (hasGirlMark()) return;
    for (const girl of readEventData()?.girls ?? []) {
        if (girl.shards < 100 && girl.source?.name === "event_dm") {
            markGirl(girl.id_girl, "DM", getText("dailyMissionGirlTitle"));
        }
    }
    for (const girl of readEventChampionGirls().reverse()) {
        markGirl(girl.girl_id, `C${girl.champ_id}`);
    }
    const trollGirls = readEventTrollGirls();
    for (let place = trollGirls.length; place > 0; place--) {
        // The click opens her details; the last one clicked stays open.
        markGirl(trollGirls[place - 1].girl_id, String(place)).trigger("click");
    }
}

/** Only on a page that is long because of them. */
export function hideOwnedGirls(): void {
    if (!hideOwnedGirlsEnabled.read()) return;
    const owned = findOwnedTiles();
    if (owned.length > 10 && countGirlTiles() > 30) owned.parent().hide();
}

export function markCompletedEvents(getTooltip: GetText): void {
    if (hasCompletedEventMark()) return;
    const text = getTooltip("eventCompleted");
    for (const [eventId, entry] of Object.entries(readEventList())) {
        if (!entry.isCompleted) continue;
        findEventCountdown(eventId).append(`<div class="tooltipHH" style="display: inline-block;">`
            + `<span class="tooltipHHtext">${text}</span>`
            + `<img src=${POWER_CALC_IMAGES.plus} class="eventCompleted" title="${text}" />`
            + `</div>`);
    }
}
