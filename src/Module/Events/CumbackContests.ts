// CumbackContests.ts -- Cumback Contest event handling and auto-collection.
//
// Cumback Contests are periodic events that reward returning players. This
// module reads the event page: the event end, and whether every girl of the
// event is won (isCompleted). It collects nothing.
//
// Depends on: the HHEvent model only -- this module parses, it does not navigate.
// Used by: EventModule.ts (called when Cumback Contest event is active)
//
import { convertTimeToInt } from "../../Helper/TimeHelper";
import { nowMs } from "../../core/clock";
import { randomInterval } from "../../core/random";
import { setTimer } from "../../core/timers/timers";
import { HHEvent, HHEventList } from "../../model/HHEvent";
import { HHEventData } from "../../game/types/HHEventData";
import { KKEventGirl } from "../../game/types/KKEventGirl";

export class CumbackContests {
    static parse(hhEvent: HHEvent, eventList: HHEventList, hhEventData: HHEventData) {
        const eventID = hhEvent.eventId;
        const refreshTimer = randomInterval(3600, 4000);

        const timeLeft = $('#contains_all #events .nc-panel .timer span[rel="expires"]').text();
        if (timeLeft !== undefined && timeLeft.length) {
            setTimer('eventCumbackGoing', Number(convertTimeToInt(timeLeft)));
        } else setTimer('eventCumbackGoing', refreshTimer);
        eventList[eventID] = {};
        eventList[eventID]["id"] = eventID;
        eventList[eventID]["type"] = hhEvent.eventType;
        eventList[eventID]["seconds_before_end"] = nowMs() + Number(convertTimeToInt(timeLeft)) * 1000;
        eventList[eventID]["next_refresh"] = nowMs() + refreshTimer * 1000;
        eventList[eventID]["isCompleted"] = true;
        const allEventGirlz = hhEventData ? hhEventData.girls as any[] : [];
        for (let currIndex = 0; currIndex < allEventGirlz.length; currIndex++) {
            const girlData: KKEventGirl = allEventGirlz[currIndex];
            if (girlData.shards < 100) {
                eventList[eventID]["isCompleted"] = false;
            }
        }
    }
}