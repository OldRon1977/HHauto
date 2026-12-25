// eventCleanup.ts -- takes events off the list (eventRegistry.ts) that are over
// or no longer wanted, with their girls and timers. Why the game is asked and
// not only the stored end: the section "Is the event still there?" there.
//
// Whether an event is wanted only its feature knows, and mechanics/ cannot
// import one: the caller hands the answer in.
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { clearTimer } from "../core/timers/timers";
import { ConfigHelper } from "../game/ConfigHelper";
import { readShownEventIds } from "../game/homePage";
import { getPage } from "../game/PageHelper";
import { isPageFromHistory } from "../game/pageHistory";
import { dropEventGirls, forgetEventGirls } from "./eventGirls";
import {
    absentFromHome, clearNavTarget, expiredIds, forgetEventGone, isEventGone, markEventGone,
    readEventList, readNavTarget, removeEventEntry, storeEventList, wasSentAway,
} from "./eventRegistry";

/** Whether the player plays the events of this type; true for a type without a switch. */
export type IsEventTypeWanted = (type: string) => boolean;

/**
 * Forgets the girls of the given event and drops every listed event that is
 * over or not wanted, with its girls. The event timers go once no unfinished
 * event is left that needs them.
 */
export function clearEventData(eventId: string, isTypeWanted: IsEventTypeWanted): void {
    const list = readEventList();
    const now = nowMs();
    for (const id of Object.keys(list)) {
        // An entry without a readable end stays, as in expiredIds:
        // parseEventPage deals with it on the next visit.
        const endsAtMs = Number(list[id].seconds_before_end);
        const isOver = Number.isFinite(endsAtMs) && endsAtMs < now;
        if (isOver || !isTypeWanted(list[id].type)) delete list[id];
    }

    const unfinished = Object.values(list).filter((entry) => !entry.isCompleted);
    if (!unfinished.some((entry) => entry.isMythic)) {
        clearTimer('eventMythicNextWave');
        clearTimer('eventMythicGoing');
    }
    if (!unfinished.some((entry) => !entry.isMythic)) clearTimer('eventGoing');

    if (Object.keys(list).length === 0) forgetEventGirls();
    else dropEventGirls((id) => !Object.prototype.hasOwnProperty.call(list, id) || id === eventId);
    storeEventList(list);
}

/** Take one event off the list and tidy what hangs off it. */
function dropEvent(eventId: string, why: string, isTypeWanted: IsEventTypeWanted): void {
    if (removeEventEntry(eventId)) {
        logHHAuto(`Event ${eventId} is over (${why}), removed from the event list.`);
    }
    clearEventData(eventId, isTypeWanted);
}

/**
 * Once per page load: did the game serve the event tab the last navigation
 * asked for? It sends a tab that no longer exists back to home.html
 * (measured), so landing there right after asking for event.html?tab=X
 * means X is over. The id is remembered as gone until the home page or the
 * event page shows it again (reconcileEventList,
 * EventModule.parsePageForEventId), so the event-page list cannot start the
 * same visit in the meantime.
 */
export function checkNavigationAnswer(isTypeWanted: IsEventTypeWanted, loadStart = readLoadStart()): void {
    const target = readNavTarget();
    if (!target) return;
    clearNavTarget();
    const gone = wasSentAway(target, loadStart, getPage(),
        ConfigHelper.getHHScriptVars("pagesIDEvent"), ConfigHelper.getHHScriptVars("pagesIDHome"));
    if (!gone) return;
    markEventGone(gone);
    dropEvent(gone, "the game sent its tab back to the home page", isTypeWanted);
}

/**
 * When this page load began. The check runs once, as the script starts on the
 * new page: if a sandbox hides timeOrigin, now is still after the navigation
 * was sent.
 */
function readLoadStart(): number {
    const origin = Number(globalThis.performance?.timeOrigin);
    return Number.isFinite(origin) && origin > 0 ? origin : nowMs();
}

/**
 * On every tick, before any block is asked: drop the entries the game no
 * longer has. Runs whatever block holds the slot -- handleEventParsing's
 * own pruning is only reached when no block does.
 *
 * Past their stored end: dropped on any page. On home.html, when the
 * widget area itself is there -- a page that did not build it says
 * nothing about the events: every event shown there is running, so a
 * refusal of it is taken back and the home scan registers it again; every
 * registry entry not shown there is dropped.
 */
export function reconcileEventList(isTypeWanted: IsEventTypeWanted): void {
    const list = readEventList();
    const expired = expiredIds(list, nowMs());
    for (const id of expired) dropEvent(id, "its end time has passed", isTypeWanted);

    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDHome")) return;
    const shownIds = readShownEventIds();
    if (!shownIds || isPageFromHistory()) return;
    for (const id of shownIds) {
        if (isEventGone(id)) {
            forgetEventGone(id);
            logHHAuto(`Event ${id} is on the home page again, taken back into account.`);
        }
    }
    const left = Object.keys(list).filter((id) => !expired.includes(id));
    for (const id of absentFromHome(left, shownIds)) dropEvent(id, "the home page no longer shows it", isTypeWanted);
}
