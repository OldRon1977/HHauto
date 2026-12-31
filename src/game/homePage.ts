// homePage.ts -- the elements of the home page (home.html).
import { getHHVars } from "./gameVars";
import { queryStringGetParam } from "./UrlHelper";

/** The button that collects the salary of all girls. */
export function findSalaryButton(): JQuery<HTMLElement> {
    return $("#collect_all_container button[id='collect_all']");
}

/** The part of the game's girl that the salary needs; `pay_in` are the seconds until it is due. */
interface PaidGirl {
    gData: { pay_in: number; salary: number };
}

/**
 * The salary that is due now, summed over the girls the game counts down on the
 * page. `salary_collect` is the sum of the page load and never grows, so it
 * serves only where the game has no list of girls; it is 0 when it is missing.
 */
export function readCollectableSalary(): number {
    const girls = Object.values((getHHVars("shared.GirlSalaryManager.girlsMap", false) ?? {}) as Record<string, PaidGirl>);
    if (girls.length === 0) return Number(getHHVars("salary_collect"));

    return girls.filter(({ gData }) => gData.pay_in <= 0).reduce((sum, { gData }) => sum + gData.salary, 0);
}

/** The label of the tile that leads to an activity, by the tile's rel attribute. Empty while the game shows no such tile. */
export function findTileLabel(tile: string): JQuery<HTMLElement> {
    return $('#homepage a[rel="' + tile + '"] .notif-position > span');
}

/** The countdown on the widget of an event, empty while the page shows no widget for it. */
export function findEventCountdown(eventId: string): JQuery<HTMLElement> {
    // The whole id: "event_30" is also a part of "event_307" and "mythic_event_30".
    return $('#contains_all #homepage .event-widget a[href*="tab="]')
        .filter((_i, link) => readEventIdOfLink(link) === eventId).find('.timer p');
}

/** The id of the event a widget leads to, "" without one. */
function readEventIdOfLink(link: HTMLElement): string {
    return queryStringGetParam(new URL(link.getAttribute("href") || '', window.location.origin).search, 'tab') || '';
}

/** The widgets of one kind of event, by the rel attribute of their links. A name can be missing. */
export function readEventWidgets(kind: string): { eventId: string; name: string }[] {
    return $(`#contains_all #homepage .event-widget a[rel="${kind}"]:not([href="#"])`).toArray().map((link) => ({
        eventId: readEventIdOfLink(link),
        name: $(link).children().first().text(),
    }));
}

/** The ids of the events with a widget, or undefined when the page did not build the widget area. */
export function readShownEventIds(): string[] | undefined {
    if ($('#contains_all #homepage .event-widget').length <= 0) return undefined;
    const ids: string[] = [];
    $('#contains_all #homepage .event-widget a[href*="tab="]').each((_i, a) => {
        const id = readEventIdOfLink(a);
        if (id) ids.push(id);
    });
    return ids;
}

/** Whether the script has marked a completed event on this page (features/eventMarks). */
export function hasCompletedEventMark(): boolean {
    return $('img.eventCompleted').length > 0;
}
