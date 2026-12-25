// eventVisit.ts -- goes to the tab of an event and enters it in the list
// (eventRegistry.ts), with its girls (eventGirls.ts). What is read is up to the
// kind of the event (eventKinds.ts).
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { ConfigHelper } from "../game/ConfigHelper";
import type { EventGirl } from "../game/EventGirl";
import { isEventPageRead, markEventPageRead, readDisplayedEventId } from "../game/eventPage";
import { readCurrentEvent, readEventData } from "../game/pageData";
import { getPage } from "../game/PageHelper";
import { gotoPage } from "../game/PageNavigationService";
import { clearEventData } from "./eventCleanup";
import {
    readEventChampionGirls, readEventTrollGirls, sortByTrollOrder,
    storeEventChampionGirls, storeEventGirl, storeEventTrollGirls,
} from "./eventGirls";
import { findEventKind, isEventReadable, isEventVisitDue } from "./eventKinds";
import type { EventKind } from "./eventKinds";
import { expiredIds, readEventList, storeEventList } from "./eventRegistry";

function goHomeWithout(eventId: string): void {
    clearEventData(eventId);
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
}

function goToEvent(eventId: string | undefined): void {
    const eventPage = ConfigHelper.getHHScriptVars("pagesIDEvent");
    if (eventId === undefined) {
        gotoPage(eventPage);
    } else if (expiredIds(readEventList(), nowMs()).includes(eventId)) {
        // The game has dropped the tab and would send the script back home, to
        // start the same visit again (#1738). readStaleEventIds drops such an
        // entry itself; this is for the other callers.
        logHHAuto(`Skipping navigation to expired event ${eventId}, dropping stale registry entry.`);
        goHomeWithout(eventId);
    } else {
        gotoPage(eventPage, { tab: eventId });
    }
}

/** Throws when the event data is not what the kind expects; nothing is stored then. */
function readOpenEvent(eventId: string, kind: EventKind): void {
    const isReadable = isEventReadable(kind);
    const eventData = readEventData() || readCurrentEvent();
    logHHAuto(`On event page : ${eventId} (${eventData?.event_name || ''})`);
    clearEventData(eventId);

    const list = readEventList();
    const girls: EventGirl[] = [];
    if (isReadable) {
        logHHAuto(`On going ${kind.type} event, parsing...`);
        if (kind.readGirls && !eventData) logHHAuto("Error getting current event Data from HH.");
        const entry = kind.readEntry({ eventId, eventType: kind.type }, eventData);
        list[eventId] = entry;
        girls.push(...kind.readGirls?.(entry, eventData) ?? []);
        kind.onRead?.(entry);
    }
    storeEventList(list);

    const trollGirls = sortByTrollOrder([...readEventTrollGirls(), ...girls.filter((girl) => girl.isOnTroll())]);
    const championGirls = [...readEventChampionGirls(), ...girls.filter((girl) => girl.isOnChampion())];
    if (trollGirls.length > 0) {
        storeEventTrollGirls(trollGirls);
        storeEventGirl(trollGirls[0]);
    }
    if (championGirls.length > 0) storeEventChampionGirls(championGirls);
    if (trollGirls.length === 0 && championGirls.length === 0) clearEventData(eventId);
}

/**
 * Reads the tab of the event if it is open, else goes there. Without an id: the
 * tab that is open, whichever it is. Returns true when the script leaves the
 * page.
 *
 * A tab is read once per page load, and again only when it is due.
 */
export async function visitEvent(eventId?: string): Promise<boolean> {
    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDEvent")) {
        goToEvent(eventId);
        return true;
    }

    const openId = readDisplayedEventId();
    if (eventId !== undefined && eventId !== openId) {
        if (openId === '') {
            logHHAuto("ERROR: No event Id found in current page, clear event data and go to home");
            goHomeWithout(eventId);
        } else {
            logHHAuto("Wrong event opened, need to change event page");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDEvent"), { tab: eventId });
        }
        return true;
    }

    const kind = findEventKind(openId);
    const isRead = isEventPageRead();
    markEventPageRead();
    if (!kind) {
        if (!isRead) logHHAuto("Not parsable event");
    } else if (!isRead || isEventVisitDue(openId)) {
        readOpenEvent(openId, kind);
    }
    return false;
}
