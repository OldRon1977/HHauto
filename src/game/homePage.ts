// homePage.ts -- the elements of the home page (home.html).
import { queryStringGetParam } from "./UrlHelper";

/** The label of the tile that leads to an activity, by the tile's rel attribute. Empty while the game shows no such tile. */
export function findTileLabel(tile: string): JQuery<HTMLElement> {
    return $('#homepage a[rel="' + tile + '"] .notif-position > span');
}

/** The countdown on the widget of an event, empty while the page shows no widget for it. */
export function findEventCountdown(eventId: string): JQuery<HTMLElement> {
    return $(`#contains_all #homepage .event-widget a[href*="${eventId}"] .timer p`);
}

/** The ids of the events with a widget, or undefined when the page did not build the widget area. */
export function readShownEventIds(): string[] | undefined {
    if ($('#contains_all #homepage .event-widget').length <= 0) return undefined;
    const ids: string[] = [];
    $('#contains_all #homepage .event-widget a[href*="tab="]').each((_i, a) => {
        const href = a.getAttribute('href') || '';
        const id = queryStringGetParam(new URL(href, window.location.origin).search, 'tab');
        if (id) ids.push(id);
    });
    return ids;
}

/** Whether the script has marked a completed event on this page (features/eventMarks). */
export function hasCompletedEventMark(): boolean {
    return $('img.eventCompleted').length > 0;
}
