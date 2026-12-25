// eventPage.ts -- what every tab of the event page (event.html) has in common.
import { queryStringGetParam } from "./UrlHelper";

/** The countdown to the end of the open event, "" when the tab shows none. */
export function readEventEndText(): string {
    return $('#contains_all #events .nc-panel .timer span[rel="expires"]').text();
}

/** The id of the open event tab, "" when the page names none. */
export function readDisplayedEventId(): string {
    const eventHref = $("#contains_all #events .events-list .event-title.active").attr("href");
    if (!eventHref) return '';
    return queryStringGetParam(new URL(eventHref, window.location.origin).search, 'tab') || '';
}
