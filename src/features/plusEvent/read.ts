// read.ts -- the state of the regular event, from the open event page.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { EventGirl } from "../../game/EventGirl";
import type { HHEventData } from "../../game/types/HHEventData";
import type { KKEventGirl } from "../../game/types/KKEventGirl";
import { eventTrollOrder, isEventGirlWanted } from "../../mechanics/eventGirls";
import { createEventEntry, EventEntry, EventRef, startEventEndTimer } from "../../mechanics/eventRegistry";

/** Throws on event data without girls. */
function readWantedGirls(eventData: HHEventData | undefined): KKEventGirl[] {
    const girls = eventData ? eventData.girls as KKEventGirl[] : [];
    return girls.filter(isEventGirlWanted);
}

/** Also sets the timer to the end of the event. */
export function readEventEntry(event: EventRef, eventData: HHEventData | undefined): EventEntry {
    const secondsToRefresh = randomInterval(3600, 4000);
    const secondsLeft = startEventEndTimer('eventGoing', secondsToRefresh);
    const isCompleted = readWantedGirls(eventData).length === 0;
    return createEventEntry(event, secondsLeft, secondsToRefresh, isCompleted);
}

/** The girls to fight for on a troll or a champion, in the order of the page. */
export function readEventGirls(entry: EventEntry, eventData: HHEventData | undefined): EventGirl[] {
    const girls: EventGirl[] = [];
    for (const girlData of readWantedGirls(eventData)) {
        const girl = new EventGirl(girlData, entry.id, entry.seconds_before_end as number);
        if (girl.isOnTroll()) {
            logHHAuto(`Event girl : ${girl.toString()} with priority : ${eventTrollOrder.read().indexOf(String(girl.troll_id))}`, girl);
        }
        if (girl.isOnChampion()) {
            logHHAuto(`Event girl : ${girl.toString()}`, girl);
        }
        if (girl.isOnTroll() || girl.isOnChampion()) girls.push(girl);
    }
    return girls;
}
