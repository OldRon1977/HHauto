// eventScan.ts -- which events the open page names, on every tick.
import { logHHAuto } from "../core/log/log";
import { clearTimer, getTimer } from "../core/timers/timers";
import { ConfigHelper } from "../game/ConfigHelper";
import { readDisplayedEventId, readOtherEventIds } from "../game/eventPage";
import { readEventWidgets } from "../game/homePage";
import { getPage } from "../game/PageHelper";
import { reconcileEventList } from "./eventCleanup";
import { getEventKinds, isEventVisitDue } from "./eventKinds";
import { forgetEventGone, isEventGone } from "./eventRegistry";

/** The ids of the events due for a visit. */
export interface DueEvents {
    eventIDs: string[];
    /** The Boss Bang on the home page; it has a block of its own (features/bossBang). */
    bossBangEventIDs: string[];
}

const isDue = (eventId: string) => eventId !== '' && !isEventGone(eventId) && isEventVisitDue(eventId);

function scanEventPage(): string[] {
    const openId = readDisplayedEventId();
    // The page shows it, so the game has it after all.
    if (openId) forgetEventGone(openId);
    else logHHAuto('Error href not found for current event');
    return [openId, ...readOtherEventIds()].filter(isDue);
}

/**
 * No event switch is turned off here when its widget is missing; the switches
 * stay as the user set them. A switch turned off with one event had to be
 * turned on again by hand for the next one.
 */
function scanHomePage(): DueEvents {
    const due: DueEvents = { eventIDs: [], bossBangEventIDs: [] };
    for (const kind of getEventKinds()) {
        const widgets = readEventWidgets(kind.idPrefix.replace(/_$/, ''));
        if (widgets.length === 0) {
            for (const timer of kind.timersOverWithEvent ?? []) {
                if (getTimer(timer) !== -1) clearTimer(timer);
            }
        }
        const target = kind.type === 'bossBang' ? due.bossBangEventIDs : due.eventIDs;
        for (const { eventId, name } of widgets) {
            if (!name) logHHAuto(`Error: No name displayed for event ${eventId}, ignoring it.`);
            else if (isDue(eventId)) target.push(eventId);
        }
    }
    return due;
}

/**
 * Also tidies the list of events first. The home page names every running
 * event, the event page the ones with a tab; any other page names none.
 */
export function scanForDueEvents(): DueEvents {
    reconcileEventList();
    const page = getPage();
    if (page === ConfigHelper.getHHScriptVars("pagesIDEvent")) return { eventIDs: scanEventPage(), bossBangEventIDs: [] };
    if (page === ConfigHelper.getHHScriptVars("pagesIDHome")) return scanHomePage();
    return { eventIDs: [], bossBangEventIDs: [] };
}
