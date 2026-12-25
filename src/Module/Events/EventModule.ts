import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { readCurrentEvent, readEventData } from "../../game/pageData";
import { getStoredValue } from "../../core/storage/storage";
import { checkTimerMustExist, clearTimer, getTimer } from "../../core/timers/timers";
import { queryStringGetParam } from "../../game/UrlHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { logHHAuto } from "../../core/log/log";
import { HHStoredVarPrefixKey } from "../../config/HHStoredVars";
import { SK } from "../../config/StorageKeys";
import { nowMs } from "../../core/clock";
import { HHEvent } from "../../model/HHEvent";
import { HHEventData } from "../../game/types/HHEventData";
import { bossBang } from "../../features/bossBang/feature";
import { cumbackContests } from "../../features/cumbackContests/feature";
import { doublePenetration } from "../../features/doublePenetration/feature";
import { readDisplayedEventId } from "../../game/eventPage";
import { checkNavigationAnswer, clearEventData, reconcileEventList } from "../../mechanics/eventCleanup";
import { readEventChampionGirls, readEventTrollGirls, storeEventChampionGirls, storeEventGirl, storeEventTrollGirls } from "../../mechanics/eventGirls";
import { forgetEventGone, isEventGone, readEventList, storeEventList } from "../../mechanics/eventRegistry";
import { kinkyCumpetition } from "../../features/kinkyCumpetition/feature";
import { livelyScene } from "../../features/livelyScene/feature";
import { mythicEvent } from "../../features/mythicEvent/feature";
import { pathOfAttraction } from "../../features/pathOfAttraction/feature";
import { plusEvent } from "../../features/plusEvent/feature";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { sultryMysteries } from "../../features/sultryMysteries/feature";

export class EventModule {
    /**
     * Whether an event of this type stays on the list. The events the script
     * only collects on stay whatever their switches say.
     */
    private static isTypeWanted(type: string): boolean {
        switch (type) {
            case 'mythic': return mythicEvent.isVisitWanted();
            case 'event': return plusEvent.isVisitWanted();
            case 'bossBang': return bossBang.isVisitWanted();
            case 'sultryMysteries': return sultryMysteries.isVisitWanted();
            default: return true;
        }
    }

    /** clearEventData of mechanics/eventCleanup.ts, with the answers of the event features. */
    static clearEventData(inEventID: string): void {
        clearEventData(inEventID, EventModule.isTypeWanted);
    }

    /** checkNavigationAnswer of mechanics/eventCleanup.ts, with the answers of the event features. */
    static checkNavigationAnswer(loadStart?: number): void {
        checkNavigationAnswer(EventModule.isTypeWanted, loadStart);
    }

    static getDisplayedIdEventPage(logging=true):string {
        const eventID = readDisplayedEventId();
        if (!eventID && logging) {
            logHHAuto('Error href not found for current event');
        }
        return eventID;
    }

    static async parseEventPage(inTab="global")
    {
        if(getPage() === ConfigHelper.getHHScriptVars("pagesIDEvent") )
        {
            const queryEventTabCheck=$("#contains_all #events");
            const eventID:string = EventModule.getDisplayedIdEventPage();
            if (inTab !== "global" && inTab !== eventID)
            {
                if(eventID === '') {
                    logHHAuto("ERROR: No event Id found in current page, clear event data and go to home");
                    EventModule.clearEventData(inTab);
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                } else {
                    logHHAuto("Wrong event opened, need to change event page");
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDEvent"),{tab:inTab});
                }
                return true;
            }

            const hhEvent = EventModule.getEvent(eventID);
            if (!hhEvent.eventTypeKnown)
            {
                if (queryEventTabCheck.attr('parsed') === undefined)
                {
                    logHHAuto("Not parsable event");
                    queryEventTabCheck[0].setAttribute('parsed', 'true');
                }
                return false;
            }
            if (queryEventTabCheck.attr('parsed') !== undefined)
            {
                if (!EventModule.checkEvent(eventID))
                {
                    return false;
                }
            }
            queryEventTabCheck[0].setAttribute('parsed', 'true');
            // Can be undefined at runtime (logged below); the parse()
            // functions have always received it as-is, so keep the historic
            // non-optional type at the call sites (WART-001).
            const hhEventData = (readEventData() || readCurrentEvent()) as HHEventData;
            logHHAuto(`On event page : ${eventID} (${hhEventData?.event_name || ''})`);
            EventModule.clearEventData(eventID);
            const eventList = readEventList();
            let eventsGirlz = readEventTrollGirls();
            const eventChamps = readEventChampionGirls();
            const Priority: string[] =(getStoredValue(HHStoredVarPrefixKey+SK.eventTrollOrder) || '').split(";");
            if ((hhEvent.isPlusEvent || hhEvent.isPlusEventMythic) && !hhEventData) {
                logHHAuto("Error getting current event Data from HH.");
            }

            if (hhEvent.isPlusEvent)
            {
                logHHAuto("On going event, parsing...");
                const entry = plusEvent.readEventEntry(hhEvent, hhEventData);
                eventList[hhEvent.eventId] = entry;
                const girls = plusEvent.readEventGirls(entry, hhEventData);
                eventsGirlz.push(...girls.filter(girl => girl.isOnTroll()));
                eventChamps.push(...girls.filter(girl => girl.isOnChampion()));
                plusEvent.onEventRead(entry);
            }
            if (hhEvent.isPlusEventMythic)
            {
                logHHAuto("On going mythic event, parsing...");
                const entry = mythicEvent.readEventEntry(hhEvent, hhEventData);
                eventList[hhEvent.eventId] = entry;
                eventsGirlz.push(...mythicEvent.readEventGirls(entry, hhEventData));
            }
            if (hhEvent.isBossBangEvent)
            {
                logHHAuto("On going bossBang event, parsing...");
                eventList[hhEvent.eventId] = bossBang.readEventEntry(hhEvent);
            }
            if (hhEvent.isSultryMysteriesEvent)
            {
                logHHAuto("On going sultry mysteries event.");
                eventList[hhEvent.eventId] = sultryMysteries.readEventEntry(hhEvent);
                sultryMysteries.onEventRead();
            }
            if (hhEvent.isLivelyScene)
            {
                logHHAuto("On going lively scene event.");
                eventList[hhEvent.eventId] = livelyScene.readEventEntry(hhEvent);
                livelyScene.onEventRead();
            }
            if (hhEvent.isDPEvent)
            {
                logHHAuto("On going double penetration event.");
                eventList[hhEvent.eventId] = doublePenetration.readEventEntry(hhEvent);
                doublePenetration.onEventRead();
            }
            if (hhEvent.isPoa)
            {
                logHHAuto("On going path of Attraction event.");
                eventList[hhEvent.eventId] = pathOfAttraction.readEventEntry(hhEvent);
            }
            if (hhEvent.isCumback)
            {
                logHHAuto("On going cumback contest event.");
                eventList[hhEvent.eventId] = cumbackContests.readEventEntry(hhEvent, hhEventData);
            }
            if (hhEvent.isKinky)
            {
                logHHAuto("On going kinky cumpetition event.");
                eventList[hhEvent.eventId] = kinkyCumpetition.readEventEntry(hhEvent, hhEventData);
            }
            storeEventList(eventList);
            eventsGirlz = eventsGirlz.filter(function (a) {
                var a_weighted = Number(Priority.indexOf(''+a.troll_id));
                if ( a.is_mythic )
                {
                    return true;
                }
                else
                {
                    return a_weighted !== -1;
                }
            });

            if (eventsGirlz.length>0 || eventChamps.length>0)
            {
                if (eventsGirlz.length>0)
                {
                    if (Priority[0]!=='')
                    {
                        eventsGirlz.sort(function (a, b) {

                            var a_weighted = Number(Priority.indexOf(''+a.troll_id));
                            if ( a.is_mythic )
                            {
                                a_weighted=a_weighted-Priority.length;
                            }
                            var b_weighted = Number(Priority.indexOf(''+b.troll_id));
                            if ( b.is_mythic )
                            {
                                b_weighted=b_weighted-Priority.length;
                            }
                            return a_weighted-b_weighted;

                        });
                    }

                    storeEventTrollGirls(eventsGirlz);
                    storeEventGirl(eventsGirlz[0]);
                }
                if (eventChamps.length>0)
                {
                    storeEventChampionGirls(eventChamps);
                }
                queryEventTabCheck[0].setAttribute('parsed', 'true');
            }
            else
            {
                queryEventTabCheck[0].setAttribute('parsed', 'true');
                EventModule.clearEventData(eventID);
            }
            return false;
        }
        else
        {
            if (inTab !== "global")
            {
                // Expired-event short-circuit (issue #1738): if the
                // entry the precondition picked is already past its
                // game-side end (seconds_before_end <= now), don't
                // navigate to /event.html with that tab. The game has
                // dropped the tab, so the navigation lands on a page
                // whose getDisplayedIdEventPage() returns '', the
                // outer if(getPage()===pagesIDEvent) branch is never
                // reached, and the loop runs forever.
                //
                // Drop the registry entry directly here so the next
                // tick's readStaleEventIds() does not pick it again.
                // That function drops expired entries itself
                // before the trigger fires; this branch is the
                // belt-and-braces guard for direct callers.
                try {
                    const end = Number(readEventList()[inTab]?.seconds_before_end);
                    if (Number.isFinite(end) && end <= nowMs()) {
                        logHHAuto(`Skipping navigation to expired event ${inTab}, dropping stale registry entry.`);
                        EventModule.clearEventData(inTab);
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                        return true;
                    }
                } catch { /* fall through to normal navigation */ }
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDEvent"),{tab:inTab});
            }
            else
            {
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDEvent"));
            }
            return true;
        }
    }

    static getEventType(inEventID:string){
        if(inEventID.startsWith(ConfigHelper.getHHScriptVars('mythicEventIDReg'))) return "mythic";
        if(inEventID.startsWith(ConfigHelper.getHHScriptVars('eventIDReg'))) return "event";
        if(inEventID.startsWith(ConfigHelper.getHHScriptVars('bossBangEventIDReg'))) return "bossBang";
        if(inEventID.startsWith(ConfigHelper.getHHScriptVars('sultryMysteriesEventIDReg'))) return "sultryMysteries";
        if(inEventID.startsWith(ConfigHelper.getHHScriptVars('doublePenetrationEventIDReg'))) return "doublePenetration";
        if(inEventID.startsWith(ConfigHelper.getHHScriptVars('poaEventIDReg'))) return "poa";
        if(inEventID.startsWith(ConfigHelper.getHHScriptVars('livelySceneEventIDReg'))) return "livelyscene";
        if(inEventID.startsWith('cumback_contest_')) return "cumback";
        if(inEventID.startsWith('kinky_event_')) return "kinky";
        return "";
    }

    static getEvent(inEventID:string): HHEvent {
        const eventType = EventModule.getEventType(inEventID);
        const isPlusEvent = inEventID.startsWith(ConfigHelper.getHHScriptVars('eventIDReg')) && plusEvent.isVisitWanted();
        const isPlusEventMythic = inEventID.startsWith(ConfigHelper.getHHScriptVars('mythicEventIDReg')) && mythicEvent.isVisitWanted();
        const isBossBangEvent = inEventID.startsWith(ConfigHelper.getHHScriptVars('bossBangEventIDReg')) && bossBang.isVisitWanted();
        const isSultryMysteriesEvent = inEventID.startsWith(ConfigHelper.getHHScriptVars('sultryMysteriesEventIDReg')) && sultryMysteries.isVisitWanted() && isFeatureUnlocked('sultryMysteries');
        const isDPEvent = inEventID.startsWith(ConfigHelper.getHHScriptVars('doublePenetrationEventIDReg'));
        // The account must be able to enter the event, not just have it in
        // the list. The locked tab still renders and getDisplayedIdEventPage()
        // returns its id, so without this the run cannot get away from that
        // page.
        const isPoa = inEventID.startsWith(ConfigHelper.getHHScriptVars('poaEventIDReg')) && isFeatureUnlocked('pathOfAttraction');
        const isLivelyScene = inEventID.startsWith(ConfigHelper.getHHScriptVars('livelySceneEventIDReg'));
        const isCumback = "cumback" === eventType;
        const isKinky = "kinky" === eventType;
        // Double Penetration, Lively Scene and Path of Attraction are events
        // the script only collects on. A visit is worth it when one of their
        // collect switches is on or a manual collect-all is waiting; without
        // that the run parsed the page and did nothing there -- measured
        // 2026-09-11, with every auto* switch off except autoQuest, the run
        // went to a Path of Attraction twelve seconds in. The type flags stay
        // as they are: on the event page itself the buttons are still drawn.
        const wantsDP = doublePenetration.isVisitWanted();
        const wantsLivelyScene = livelyScene.isVisitWanted();
        const wantsPoa = pathOfAttraction.isVisitWanted();
        return {
            eventTypeKnown: eventType !== '',
            eventId: inEventID,
            eventType: eventType,
            isPlusEvent: isPlusEvent, // and activated
            isPlusEventMythic: isPlusEventMythic, // and activated
            isBossBangEvent: isBossBangEvent, // and activated
            isSultryMysteriesEvent: isSultryMysteriesEvent, // and activated
            isDPEvent: isDPEvent, // type only, the switches count in isEnabled
            isLivelyScene: isLivelyScene, // type only, the switches count in isEnabled
            isPoa: isPoa, // type and account access, the switches count in isEnabled
            isCumback: isCumback,
            isKinky: isKinky,
            isEnabled: isPlusEvent || isPlusEventMythic || isBossBangEvent || isSultryMysteriesEvent
                || (isDPEvent && wantsDP) || (isPoa && wantsPoa) || (isLivelyScene && wantsLivelyScene)
        }
    }

    static checkEvent(inEventID:string)
    {
        const eventList = readEventList();
        const hhEvent = EventModule.getEvent(inEventID);
        if(!hhEvent.eventTypeKnown || hhEvent.eventTypeKnown && !hhEvent.isEnabled)
        {
            return false;
        }
        if (!eventList.hasOwnProperty(inEventID))
        {
            return true;
        }
        else
        {
            if (eventList[inEventID]["isCompleted"])
            {
                return false;
            }
            else
            {
            return (
                    Number(eventList[inEventID].next_refresh)<nowMs()
                    ||
                    (hhEvent.isPlusEventMythic && checkTimerMustExist('eventMythicNextWave'))
                    ||
                    // No eventSultryMysteryAutoOpen condition here on purpose:
                    // the grid automation is its own pipeline block and
                    // navigates itself. Re-parsing the event page for as long
                    // as that timer sat expired started one click chain per
                    // tick.
                    (hhEvent.isSultryMysteriesEvent && checkTimerMustExist('eventSultryMysteryShopRefresh'))
                    ||
                    (hhEvent.isDPEvent && checkTimerMustExist('nextDpEventCollectTime'))
                    ||
                    (hhEvent.isLivelyScene && checkTimerMustExist('nextLivelySceneEventCollectTime'))
                    );
            }
        }
    }

    static parsePageForEventId()
    {
        function getEventQuery(event:string):string {
            return `#contains_all #homepage .event-widget a[rel="${event}"]:not([href="#"])`;
        }
        const eventQuery = getEventQuery("event");
        const mythicEventQuery = getEventQuery("mythic_event");
        const bossBangEventQuery = getEventQuery("boss_bang_event");
        const sultryMysteriesEventQuery = getEventQuery("sm_event");
        const dpEventQuery = getEventQuery("dp_event");
        const livelySceneEventQuery = getEventQuery("lively_scene_event");
        const seasonalEventQuery = '#contains_all #homepage .seasonal-event a, #contains_all #homepage .mega-event a';
        const poaEventQuery = getEventQuery("path_event");
        reconcileEventList(EventModule.isTypeWanted);
        const eventIDs:string[] =[];
        const ongoingEventIDs:string[] =[];
        const bossBangEventIDs:string[]=[];
        const currentPage = getPage();

        function parseForEventId(query:string, eventList:string[]){
            let parsedURL:URL;
            let eventId:string;
            const queryResults=$(query);
            for(let index = 0;index < queryResults.length;index++)
            {
                parsedURL = new URL(queryResults[index].getAttribute("href")||'',window.location.origin);
                eventId = queryStringGetParam(parsedURL.search,'tab') || '';
                const eventName = $(queryResults[index]).children().first().text();
                if (!eventName || eventName === '') {
                    logHHAuto(`Error: No name displayed for event ${eventId}, ignoring it.`);
                    continue;
                }
                if (eventId !== '' && !isEventGone(eventId) && EventModule.checkEvent(eventId))
                {
                    eventList.push(eventId);
                }
                if (eventId !== '') { ongoingEventIDs.push(eventId); }
            }
        }

        if (currentPage === ConfigHelper.getHHScriptVars("pagesIDEvent"))
        {
            const currentPageEventId: string = EventModule.getDisplayedIdEventPage();
            // The page shows it, so the game has it after all.
            if (currentPageEventId) forgetEventGone(currentPageEventId);
            if (currentPageEventId !== null && !isEventGone(currentPageEventId) && EventModule.checkEvent(currentPageEventId))
            {
                eventIDs.push(currentPageEventId);
            }

            let parsedURL:URL;
            let eventId:string;
            const eventsQuery = '.events-list a.event-title:not(.active)';
            const queryResults=$(eventsQuery);
            for(let index = 0;index < queryResults.length;index++)
            {
                parsedURL = new URL(queryResults[index].getAttribute("href")||'',window.location.origin);
                eventId = queryStringGetParam(parsedURL.search,'tab') || '';
                if (eventId !== '' && !isEventGone(eventId) && EventModule.checkEvent(eventId))
                {
                    eventIDs.push(eventId);
                }
            }
        }
        else if (currentPage === ConfigHelper.getHHScriptVars("pagesIDHome"))
        {
            parseForEventId(eventQuery,eventIDs);
            parseForEventId(mythicEventQuery,eventIDs);
            parseForEventId(poaEventQuery,eventIDs);
            parseForEventId(bossBangEventQuery,bossBangEventIDs);
            parseForEventId(sultryMysteriesEventQuery,eventIDs);
            parseForEventId(getEventQuery("cumback_contest"),eventIDs);
            parseForEventId(getEventQuery("kinky_event"),eventIDs);
            if ($(sultryMysteriesEventQuery).length <= 0 && getTimer("eventSultryMysteryShopRefresh") !== -1)
            {
                // event is over
                clearTimer("eventSultryMysteryShopRefresh");
            }
            if ($(sultryMysteriesEventQuery).length <= 0 && getTimer("eventSultryMysteryAutoOpen") !== -1)
            {
                // event is over -- keys are reset at the end of a Sultry
                // Mysteries event, so a pending key check is meaningless
                clearTimer("eventSultryMysteryAutoOpen");
            }
            if ($(bossBangEventQuery).length <= 0 && (getTimer('nextBossBangTime') !== -1 || getTimer('eventBossBangGoing') !== -1))
            {
                // Event is over. Unlike the collect-all timers of PoV/PoG/
                // Seasonal -- which their own block re-arms on every run and
                // which therefore only ever show a countdown -- nextBossBangTime
                // is a back-off BossBang arms when a step cannot go on, and it
                // is never re-armed once the event is gone, because the
                // precondition can no longer be met. Without this the timer
                // stays expired forever and the status panel keeps reporting
                // "Time's up!" for an event that does not exist.
                clearTimer('nextBossBangTime');
                clearTimer('eventBossBangGoing');
            }
            parseForEventId(dpEventQuery,eventIDs);
            parseForEventId(livelySceneEventQuery,eventIDs);
            // No event switch is turned off here when its banner is missing;
            // the switches stay as the user set them. Double Penetration and
            // Lively Scene are only visited for an event ID parsed above, the
            // seasonal block asks the game's own event globals
            // (isEventActive of features/seasonal), which every page carries, and
            // Path of Valor / Glory check availability on their own page --
            // their home banner shows only briefly between waves. A switch
            // turned off with one event had to be turned on again by hand for
            // the next one.
        }
        return {eventIDs:eventIDs,bossBangEventIDs:bossBangEventIDs};
    }
}
