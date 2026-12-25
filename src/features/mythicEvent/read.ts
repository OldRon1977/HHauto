// read.ts -- the state of the mythic event, from the open event page.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { clearTimer, setTimer } from "../../core/timers/timers";
import { EventGirl } from "../../game/EventGirl";
import { readMythicWave } from "../../game/mythicEventPage";
import type { HHEventData } from "../../game/types/HHEventData";
import type { KKEventGirl } from "../../game/types/KKEventGirl";
import { eventTrollOrder, isEventGirlWanted } from "../../mechanics/eventGirls";
import { createEventEntry, EventEntry, EventRef, startEventEndTimer } from "../../mechanics/eventRegistry";

// Shortest delay until the next look at the page. An open event page can show a
// timer of 0 without showing the new wave yet; taking that 0 over would
// parse the same page again on every tick instead of leaving it.
const MIN_WAVE_RECHECK_SECONDS = 60;

/** Throws on event data without girls. */
function readWantedGirls(eventData: HHEventData | undefined): KKEventGirl[] {
    const girls = eventData ? eventData.girls as KKEventGirl[] : [];
    return girls.filter(isEventGirlWanted);
}

/** Also sets the timers to the end of the event and to the next wave. */
export function readEventEntry(event: EventRef, eventData: HHEventData | undefined): EventEntry {
    const secondsToRefresh = randomInterval(3600, 4000);

    // An expired wave timer is what sends handleEventParsing here
    // (readStaleEventIds). It ends with this visit, whatever the page
    // shows; the page sets the next one below.
    clearTimer('eventMythicNextWave');

    const secondsLeft = startEventEndTimer('eventMythicGoing', secondsToRefresh);
    const wave = readWantedGirls(eventData).length > 0 ? readMythicWave() : undefined;
    if (wave?.secondsToNextWave !== undefined) {
        setTimer('eventMythicNextWave', Math.max(wave.secondsToNextWave, MIN_WAVE_RECHECK_SECONDS));
    }
    const isLastWaveOver = wave?.shardsLeft === 0 && wave.secondsToNextWave === undefined;
    return { ...createEventEntry(event, secondsLeft, secondsToRefresh, !wave || isLastWaveOver), isMythic: true };
}

/** The girls to fight for on a troll right now; none between two waves. */
export function readEventGirls(entry: EventEntry, eventData: HHEventData | undefined): EventGirl[] {
    const wave = readMythicWave();
    if (!wave || wave.shardsLeft === 0) return [];
    const girls = readWantedGirls(eventData)
        .map(girl => new EventGirl(girl, entry.id, entry.seconds_before_end as number, true))
        .filter(girl => girl.isOnTroll());
    for (const girl of girls) {
        logHHAuto(`Event girl : ${girl.toString()} with priority : ${eventTrollOrder.read().indexOf(String(girl.troll_id))}`, girl);
    }
    return girls;
}
