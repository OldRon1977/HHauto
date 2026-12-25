// PlusEvents.ts -- Plus Events: parsing and display for event overlay info.
//
// Plus Events are the regular events with girls on trolls and champions. This
// module reads the event page: the event end, and the girls still worth
// fighting for, which it lists for the troll and champion fights. Once every
// girl is won it collects the event chest.
//
// Depends on: EventModule.ts (event detection and routing)
// Used by: EventModule.ts (called when Plus Events are active)
//
import { getStoredValue } from "../../core/storage/storage";
import { randomInterval } from "../../core/random";
import { logHHAuto } from "../../core/log/log";
import { HHStoredVarPrefixKey } from "../../config/HHStoredVars";
import { SK } from "../../config/StorageKeys";
import { EventGirl } from "../../model/EventGirl";
import { createEventEntry, EventList, EventRef, startEventEndTimer } from "../../mechanics/eventRegistry";
import { HHEventData } from "../../game/types/HHEventData";
import { KKEventGirl } from "../../game/types/KKEventGirl";
import { EventModule } from "./EventModule";
import { GirlWithSkins, isStillWorthFighting } from "./GirlSkins.pure";

export class PlusEvent {
    static parse(hhEvent: EventRef, eventList: EventList, hhEventData: HHEventData, eventsGirlz: EventGirl[], eventChamps: EventGirl[]) {
        const eventID = hhEvent.eventId;
        const Priority: string[] = (getStoredValue(HHStoredVarPrefixKey + SK.eventTrollOrder) || '').split(";");
        const refreshTimer = randomInterval(3600, 4000);

        const secondsLeft = startEventEndTimer('eventGoing', refreshTimer);
        eventList[eventID] = createEventEntry(hhEvent, secondsLeft, refreshTimer, true);
        const allEventGirlz = hhEventData ? hhEventData.girls as any[] : [];
        for (let currIndex = 0; currIndex < allEventGirlz.length; currIndex++) {
            const girlData: KKEventGirl = allEventGirlz[currIndex];
            // Same as the mythic path (#1842): an owned girl may still owe a
            // skin, and +Girl Skins says the user wants it.
            const wantsSkins = getStoredValue(HHStoredVarPrefixKey + SK.plusGirlSkins) === "true";
            if (isStillWorthFighting(girlData.shards, wantsSkins, girlData as unknown as GirlWithSkins)) {
                eventList[eventID]["isCompleted"] = false;
                const eventGirl = new EventGirl(girlData, eventID, eventList[eventID]["seconds_before_end"] as number);

                if (eventGirl.isOnTroll()) {
                    logHHAuto(`Event girl : ${eventGirl.toString()} with priority : ${Priority.indexOf('' + eventGirl.troll_id)}`, eventGirl);
                    eventsGirlz.push(eventGirl);
                }
                if (eventGirl.isOnChampion()) {
                    logHHAuto(`Event girl : ${eventGirl.toString()}`, eventGirl);
                    eventChamps.push(eventGirl);
                }
            }
        }
        if (eventList[eventID]["isCompleted"]) {
            EventModule.collectEventChestIfPossible();
        }
    }
}