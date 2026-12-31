// eventPage.ts -- what every tab of the event page (event.html) has in common.
import { queryStringGetParam } from "./UrlHelper";

/** The countdown to the end of the open event, "" when the tab shows none. */
export function readEventEndText(): string {
    return $('#contains_all #events .nc-panel .timer span[rel="expires"]').text();
}

/** The tile of a girl in the list of rewards, empty when the tab does not show her. */
export function findGirlTile(girlId: number): JQuery<HTMLElement> {
    return $(`#events .scroll-area .nc-event-list-reward-container .nc-event-list-reward[data-select-girl-id=${girlId}]`);
}

/** The tiles of the rewards the player has. */
export function findOwnedTiles(): JQuery<HTMLElement> {
    return $('.nc-event-list-reward.already-owned');
}

export function countGirlTiles(): number {
    return $('.nc-event-list-reward.girl_ico').length;
}

/** Whether the script has marked a girl on this page (features/eventMarks). */
export function hasGirlMark(): boolean {
    return $('.HHEventPriority').length > 0;
}

const readTabId = (href: string | null | undefined): string =>
    href ? queryStringGetParam(new URL(href, window.location.origin).search, 'tab') || '' : '';

/** The id of the open event tab, "" when the page names none. */
export function readDisplayedEventId(): string {
    return readTabId($("#contains_all #events .events-list .event-title.active").attr("href"));
}

/** The ids of the tabs that are not open. */
export function readOtherEventIds(): string[] {
    return $('.events-list a.event-title:not(.active)').toArray()
        .map((link) => readTabId(link.getAttribute("href")))
        .filter((id) => id !== '');
}

// The mark is on the page itself, so it lasts exactly as long as the page.
const READ_MARK = 'parsed';

/** Whether the script has read this page already (markEventPageRead). */
export function isEventPageRead(): boolean {
    return $("#contains_all #events").attr(READ_MARK) !== undefined;
}

export function markEventPageRead(): void {
    $("#contains_all #events").attr(READ_MARK, 'true');
}
