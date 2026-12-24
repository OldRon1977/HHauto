// MythicEvent.ts -- Mythic event: wave tracking and troll fight coordination.
//
// Mythic events hand out one girl on a troll in waves of shards. This module
// reads the event page: the event end, the next wave, whether the girl (or a
// skin the user wants) is still to win, and lists her for the troll fights.
//
// Depends on: EventGirl and GirlSkins.pure.ts (girl and skin data)
// Used by: EventModule.ts (called when a Mythic event is active)
//
import { getStoredValue } from "../../core/storage/storage";
import { GirlWithSkins, isStillWorthFighting } from "./GirlSkins.pure";
import { convertTimeToInt } from "../../Helper/TimeHelper";
import { nowMs } from "../../core/clock";
import { randomInterval } from "../../core/random";
import { clearTimer, setTimer } from "../../core/timers/timers";
import { logHHAuto } from "../../core/log/log";
import { HHStoredVarPrefixKey } from "../../config/HHStoredVars";
import { SK } from "../../config/StorageKeys";
import { EventGirl } from "../../model/EventGirl";
import { HHEvent, HHEventList } from "../../model/HHEvent";
import { HHEventData } from "../../game/types/HHEventData";
import { KKEventGirl } from "../../game/types/KKEventGirl";

// Shortest delay until the next look at the page. An open event page can show a
// timer of 0 without showing the new wave yet; taking that 0 over would
// parse the same page again on every tick instead of leaving it.
const MIN_WAVE_RECHECK_SECONDS = 60;

export class MythicEvent {
    static parse(hhEvent: HHEvent, eventList: HHEventList, hhEventData: HHEventData, eventsGirlz: EventGirl[], _eventChamps: EventGirl[]) {
        const eventID = hhEvent.eventId;
        const Priority: string[] = (getStoredValue(HHStoredVarPrefixKey + SK.eventTrollOrder) || '').split(";");
        const refreshTimer = randomInterval(3600, 4000);

        // An expired wave timer is what sends handleEventParsing here
        // (getStaleEventIDs). It ends with this visit, whatever the page
        // shows; the page sets the next one below.
        clearTimer('eventMythicNextWave');

        const timeLeft = $('#contains_all #events .nc-panel .timer span[rel="expires"]').text();
        if (timeLeft !== undefined && timeLeft.length) {
            setTimer('eventMythicGoing', Number(convertTimeToInt(timeLeft)));
        } else setTimer('eventMythicGoing', refreshTimer);
        eventList[eventID] = {};
        eventList[eventID]["id"] = eventID;
        eventList[eventID]["type"] = hhEvent.eventType;
        eventList[eventID]["isMythic"] = true;
        eventList[eventID]["seconds_before_end"] = nowMs() + Number(convertTimeToInt(timeLeft)) * 1000;
        eventList[eventID]["next_refresh"] = nowMs() + refreshTimer * 1000;
        eventList[eventID]["isCompleted"] = true;
        const allEventGirlz = hhEventData ? hhEventData.girls as any[] : [];
        for (let currIndex = 0; currIndex < allEventGirlz.length; currIndex++) {
            const girlData: KKEventGirl = allEventGirlz[currIndex];
            const ShardsQuery = '#events .nc-panel .nc-panel-body .nc-event-reward-container .nc-events-prize-locations-container .shards-info span.number';
            const timerQuery = '#events .nc-panel .nc-panel-body .nc-event-reward-container .nc-events-prize-locations-container .shards-info span.timer'
            if ($(ShardsQuery).length > 0) {
                const remShards = Number($(ShardsQuery)[0].innerText);
                const nextWave = ($(timerQuery).length > 0) ? convertTimeToInt($(timerQuery)[0].innerText) : -1;
                // A girl you already own can still owe you a skin (#1842). The
                // game says so on the girl itself -- preview.grade_skins_data
                // carries is_released/is_owned per skin -- so +Girl Skins works
                // here the same way it already worked for love raids.
                const wantsSkins = getStoredValue(HHStoredVarPrefixKey + SK.plusGirlSkins) === "true";
                if (isStillWorthFighting(girlData.shards, wantsSkins, girlData as unknown as GirlWithSkins)) {
                    eventList[eventID]["isCompleted"] = false;
                    if (nextWave !== -1) {
                        setTimer('eventMythicNextWave', Math.max(nextWave, MIN_WAVE_RECHECK_SECONDS));
                    }
                    const eventGirl = new EventGirl(girlData, eventID, eventList[eventID]["seconds_before_end"] as number, true);
                    if (remShards !== 0) {

                        if (eventGirl.isOnTroll()) {
                            logHHAuto(`Event girl : ${eventGirl.toString()} with priority : ${Priority.indexOf('' + eventGirl.troll_id)}`, eventGirl);
                            eventsGirlz.push(eventGirl);
                        }
                    }
                    else {
                        if (nextWave === -1) {
                            eventList[eventID]["isCompleted"] = true;
                        }
                    }
                }
            }
        }
    }
}