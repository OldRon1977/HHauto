// eventRegistry.ts -- the list of the running events the script knows.
//
// The registry is the list handleEventParsing walks to pick the next event
// page to visit: one entry per event id. EventModule fills it: on a visit it
// asks the module of the open event for the entry. What a single event needs
// of the list stands here, below all of them.
//
// Declares the list and the ids the game refused. config/HHStoredVars.ts loads
// this file, so that they are registered whoever else imports it.
import { nowMs } from "../core/clock";
import { defineState } from "../core/state/defineState";
import { jsonType } from "../core/state/stateTypes";
import { getStoredValue } from "../core/storage/storage";
import { checkTimerMustExist, setTimer } from "../core/timers/timers";
import { readEventEndText } from "../game/eventPage";
import { lastNavTarget } from "../game/PageNavigationService";
import type { NavTarget } from "../game/PageNavigationService";
import { convertTimeToInt } from "../game/timerText";
import { mythicEventEnabled } from "./eventGirls";

/** The event a module is asked to look at. */
export interface EventRef {
    eventId: string;
    eventType: string;
}

/** One stored entry. The names are the stored ones; both times are ms since 1970, despite the first name. */
export interface EventEntry {
    id: string;
    type: string;
    seconds_before_end?: number;
    /** From then on the event page is due for another visit. */
    next_refresh?: number;
    /** Nothing is left to do here for the rest of the event. */
    isCompleted?: boolean;
    isMythic?: boolean;
}

/** By event id. */
export type EventList = Record<string, EventEntry>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const eventList = defineState({
    key: "Temp_eventsList",
    kind: "cache",
    // The entries are not checked one by one.
    type: jsonType((value): value is EventList => isRecord(value)),
});

const goneEvents = defineState({
    key: "Temp_eventsGone",
    kind: "session",
    type: jsonType((value): value is Record<string, number> =>
        isRecord(value) && Object.values(value).every((item) => typeof item === "number")),
});

/** The stored list, empty when there is none. A change needs storeEventList. */
export function readEventList(): EventList {
    return eventList.read() ?? {};
}

/** Stores the list; an empty one removes the key. */
export function storeEventList(list: EventList): void {
    if (Object.keys(list).length === 0) eventList.clear();
    else eventList.write(list);
}

export function createEventEntry(event: EventRef, secondsLeft: number, secondsToRefresh: number, isCompleted: boolean): EventEntry {
    return {
        id: event.eventId,
        type: event.eventType,
        seconds_before_end: nowMs() + secondsLeft * 1000,
        next_refresh: nowMs() + secondsToRefresh * 1000,
        isCompleted,
    };
}

/**
 * Sets the timer to the end of the open event and returns the seconds left.
 *
 * On a tab without a countdown the timer runs until the next visit, and the
 * event counts as ending in 15 to 17 minutes (convertTimeToInt).
 */
export function startEventEndTimer(timer: string, secondsToRefresh: number): number {
    const endText = readEventEndText();
    const secondsLeft = convertTimeToInt(endText);
    setTimer(timer, endText ? secondsLeft : secondsToRefresh);
    return secondsLeft;
}

/**
 * The registered, unfinished events of one type that are still running:
 * not past their stored end, not refused by the game (#1925). The blocks
 * that navigate to an event tab ask this in their precondition, and the
 * scheduler re-asks it on every continuation -- an entry that outlived its
 * event kept a held run navigating to a dead tab for hours.
 */
export function readRunningEventIds(type: string): string[] {
    const eventIDs: string[] = [];
    const list = readEventList();
    const now = nowMs();
    const expired = new Set(expiredIds(list, now));
    for (const eventID of Object.keys(list)) {
        if (list[eventID]["type"] === type && !list[eventID]["isCompleted"]
            && !expired.has(eventID) && !isEventGone(eventID)) {
            eventIDs.push(eventID);
        }
    }
    return eventIDs;
}

/** Whether an event is listed, unfinished and not past its end. Without a readable end it counts as over. */
export function isEventActive(eventId: string): boolean {
    const list = readEventList();
    if (!Object.prototype.hasOwnProperty.call(list, eventId) || list[eventId].isCompleted) return false;
    const endsAtMs = Number(list[eventId].seconds_before_end);
    return Number.isFinite(endsAtMs) && endsAtMs > nowMs();
}

/**
 * Drops the entries whose stored end has passed, from the list and from the
 * storage. The game has replaced or removed the tab of such an event, so no
 * visit can refresh the entry: it would stay due forever and
 * handleEventParsing would reload in a loop (#1738). An entry without a
 * readable end stays, parseEventPage deals with it on the next visit.
 */
function dropExpiredEvents(list: EventList, now: number): void {
    const expired = expiredIds(list, now);
    if (expired.length === 0) return;
    for (const id of expired) delete list[id];
    storeEventList(list);
}

/**
 * The unfinished events due for another visit: next_refresh has passed or
 * cannot be read, or it is a mythic event whose next wave is due -- the girl
 * is back on her troll then, and next_refresh can still be an hour away.
 * Expired entries are dropped first (dropExpiredEvents).
 *
 * Only the mythic wave timer counts here. The mythic event clears it on every
 * visit, so it cannot call for a second one. The collect and shop timers that
 * EventModule.checkEvent also looks at stay expired while their setting is
 * off, and would reload the event page on every tick.
 *
 * A stored list that cannot be read yields one made-up id, so that the caller
 * still visits the event page, which stores the list anew.
 */
export function readStaleEventIds(now: number = nowMs()): string[] {
    const list = eventList.read();
    if (!list) return getStoredValue(eventList.key) ? ["__parse_error__"] : [];
    dropExpiredEvents(list, now);
    const isMythicWaveDue = mythicEventEnabled.read() && checkTimerMustExist("eventMythicNextWave");
    return Object.keys(list).filter((id) => {
        const entry = list[id];
        if (!entry || entry.isCompleted) return false;
        if (entry.isMythic && isMythicWaveDue) return true;
        const nextRefresh = Number(entry.next_refresh);
        return !Number.isFinite(nextRefresh) || nextRefresh <= now;
    });
}

/**
 * The event to visit next, or undefined: a due one of the list first, else
 * one of the ids seen on the page that the list does not know yet. The latter
 * is the first visit of an event that has just started. Without it nothing
 * would read the page until the player opens it, and a mythic event would
 * never set eventMythicGoing, which the mythic fights wait for.
 *
 * The block asks this for its precondition and for its step. Both must agree:
 * visiting any other event leaves the due one due, and the block runs again
 * on every tick (#1673).
 */
export function chooseEventToVisit(seenIds: string[]): string | undefined {
    const staleIds = readStaleEventIds();
    if (staleIds.length > 0) return staleIds[0];
    const list = readEventList();
    return seenIds.find((id) => !Object.prototype.hasOwnProperty.call(list, id));
}

/**
 * Mark one event as due for a re-read (#1843).
 *
 * handleEventParsing picks up any event whose next_refresh has passed, so
 * setting it to zero is enough to have the pipeline visit the event page on
 * its next pass -- no extra navigation.
 *
 * A no-op for an event that is not in the registry: the entry is created by
 * parseEventPage, and an id that is not there yet gets visited anyway
 * (chooseEventToVisit).
 */
export function markEventStale(eventId: string): void {
    if (!eventId) return;
    const list = readEventList();
    if (!list[eventId]) return;
    list[eventId].next_refresh = 0;
    storeEventList(list);
}

// ---------------------------------------------------------------------------
// Is the event still there? (#1925)
//
// The registry keeps an event until something removes it. Its end time is the
// countdown the event page showed on the last visit, turned into a ms epoch --
// right as long as the game keeps to it, and never re-checked otherwise. When
// the entry outlived the event, a block that navigates to the event tab
// looped: the game sends a tab that no longer exists straight back to
// home.html (measured: sm_event_, boss_bang_event_ and event_ alike, a server
// redirect, event.html never loads), the block ran again on home, and so on
// for hours, because no block's precondition but handleEventParsing's ever
// pruned the registry -- and that one is never asked while another block holds
// the slot.
//
// So the game decides, from two things it shows on every visit:
//   - the redirect itself: a navigation to event.html?tab=X whose next page
//     load is not that event page means X is gone (wasSentAway);
//   - the home page: every running event has its widget there, an
//     a[href*="tab=<id>"] inside .event-widget, with its time left
//     (measured on home.html). A registry entry without one is gone
//     (absentFromHome).
// The home page also takes a refusal back: an event it shows is running,
// whatever the redirect seemed to say. The stored end time stays as the
// fallback for every other page.
// ---------------------------------------------------------------------------

/**
 * Refused ids kept at most. No time limit: a refusal holds until the home page
 * or the event page shows the event again (forgetEventGone) -- the game says
 * it is there, so a wrong verdict costs one home visit, not hours. The cap
 * only keeps the list from growing over a long session.
 */
export const EVENTS_GONE_MAX = 50;
/** The page load that answers a navigation starts within this window. */
export const NAV_ANSWER_WINDOW_MS = 30_000;
/**
 * How far the target may lie after the load start. Firefox with
 * resistFingerprinting rounds Date.now() and timeOrigin, so the target can
 * read as a few milliseconds later than the load it caused.
 */
export const NAV_CLOCK_TOLERANCE_MS = 2_000;

/**
 * The event tab the game refused, or null.
 *
 * Only the first page load after the navigation answers it: the target was
 * written around the start of this document -- the check runs once, as the
 * script starts, before this page can navigate itself -- and not longer ago
 * than the window. A later load -- the player clicking around, a reload an
 * hour on -- says nothing about that tab. And only home.html is the
 * refusal: that is where the game sends a dead tab. Landing anywhere else --
 * the logged-out intro, a maintenance page -- says nothing about the event.
 */
export function wasSentAway(
    target: NavTarget | null,
    loadStart: number,
    currentPage: string,
    eventPage: string,
    homePage: string,
): string | null {
    if (!target || !target.tab || target.page !== eventPage) return null;
    if (target.at - loadStart > NAV_CLOCK_TOLERANCE_MS || loadStart - target.at > NAV_ANSWER_WINDOW_MS) return null;
    return currentPage === homePage ? target.tab : null;
}

/** Registry ids the home page no longer shows a widget for. */
export function absentFromHome(registryIds: string[], homeTabs: string[]): string[] {
    const shown = new Set(homeTabs);
    return registryIds.filter(id => !shown.has(id));
}

/** Registry ids whose stored end lies in the past. */
export function expiredIds(eventList: Record<string, { seconds_before_end?: unknown } | undefined>, now: number): string[] {
    return Object.keys(eventList).filter(id => {
        const end = Number(eventList[id]?.seconds_before_end);
        return Number.isFinite(end) && end <= now;
    });
}

export function readNavTarget(): NavTarget | null {
    return lastNavTarget.read() ?? null;
}

export function clearNavTarget(): void {
    lastNavTarget.clear();
}

export function markEventGone(eventId: string, now: number = nowMs()): void {
    const gone = goneEvents.read() ?? {};
    gone[eventId] = now;
    const newestFirst = Object.keys(gone).sort((a, b) => gone[b] - gone[a]);
    for (const id of newestFirst.slice(EVENTS_GONE_MAX)) delete gone[id];
    goneEvents.write(gone);
}

export function isEventGone(eventId: string): boolean {
    return Object.prototype.hasOwnProperty.call(goneEvents.read() ?? {}, eventId);
}

/** The game serves the event again: forget that it once refused it. */
export function forgetEventGone(eventId: string): void {
    const gone = goneEvents.read() ?? {};
    if (!Object.prototype.hasOwnProperty.call(gone, eventId)) return;
    delete gone[eventId];
    goneEvents.write(gone);
}

/** Remove one entry. The caller tidies what hangs off it (eventCleanup.ts). */
export function removeEventEntry(eventId: string): boolean {
    const list = readEventList();
    if (!Object.prototype.hasOwnProperty.call(list, eventId)) return false;
    delete list[eventId];
    storeEventList(list);
    return true;
}
