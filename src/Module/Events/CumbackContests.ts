// CumbackContests.ts -- Cumback Contest event handling and auto-collection.
//
// Cumback Contests are periodic events that reward returning players. This
// module reads the event page: the event end, and whether every girl of the
// event is won (isCompleted). It collects nothing.
//
// Depends on: eventRegistry.ts -- this module parses, it does not navigate.
// Used by: EventModule.ts (called when Cumback Contest event is active)
//
import { randomInterval } from "../../core/random";
import { HHEventData } from "../../game/types/HHEventData";
import { KKEventGirl } from "../../game/types/KKEventGirl";
import { createEventEntry, EventList, EventRef, startEventEndTimer } from "../../mechanics/eventRegistry";

export class CumbackContests {
    static parse(hhEvent: EventRef, eventList: EventList, hhEventData: HHEventData) {
        const refreshTimer = randomInterval(3600, 4000);
        const secondsLeft = startEventEndTimer('eventCumbackGoing', refreshTimer);
        const allEventGirlz: KKEventGirl[] = hhEventData ? hhEventData.girls as any[] : [];
        const isCompleted = !allEventGirlz.some((girl) => girl.shards < 100);
        eventList[hhEvent.eventId] = createEventEntry(hhEvent, secondsLeft, refreshTimer, isCompleted);
    }
}
