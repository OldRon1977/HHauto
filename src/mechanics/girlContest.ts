// girlContest.ts -- what Cumback Contest and Kinky Cumpetition do alike.
//
// Both are events with girls to win. The open event page gives the entry of the
// list of running events: the event end, the next re-read, and whether every
// girl is won. Nothing is collected.
//
// Used by: features/cumbackContests, features/kinkyCumpetition

import { randomInterval } from "../core/random";
import { readEventEndText } from "../game/eventPage";
import { convertTimeToInt } from "../game/timerText";
import type { HHEventData } from "../game/types/HHEventData";
import type { KKEventGirl } from "../game/types/KKEventGirl";
import { createEventEntry } from "./eventRegistry";
import type { EventEntry, EventRef } from "./eventRegistry";

/** Throws on event data without girls. */
export function readGirlContestEntry(event: EventRef, eventData: HHEventData | undefined): EventEntry {
    const secondsToRefresh = randomInterval(3600, 4000);
    const secondsLeft = convertTimeToInt(readEventEndText());
    const girls = eventData ? eventData.girls as KKEventGirl[] : [];
    const isCompleted = !girls.some((girl) => girl.shards < 100);
    return createEventEntry(event, secondsLeft, secondsToRefresh, isCompleted);
}
