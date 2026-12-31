// eventKinds.ts -- the kinds of events the script knows, and which of them it
// follows.
//
// Each event feature describes its kind in the `event` field of its manifest.
// mechanics/ cannot import a feature, so app/eventKinds.ts hands them in
// before the script starts. Until then no event is known.
import { nowMs } from "../core/clock";
import { checkTimerMustExist } from "../core/timers/timers";
import type { EventGirl } from "../game/EventGirl";
import type { HHEventData } from "../game/types/HHEventData";
import { readEventList } from "./eventRegistry";
import type { EventEntry, EventRef } from "./eventRegistry";

export interface EventKind {
    /** The type in the stored entry. Renaming it orphans the stored entries. */
    type: string;
    /** What the ids start with; a number follows. The home page names the widget the same, without the last "_". */
    idPrefix: string;
    /** Whether a switch makes a visit worth it. Without it the event is only read when it is open. */
    isVisitWanted?: () => boolean;
    /**
     * For an event the script plays: with the switch off it is neither read nor
     * kept in the list. The others are read whenever they are open.
     */
    isIgnoredUnlessWanted?: true;
    /** Whether the account may enter. The tab of a locked event still opens and names its id. */
    isUnlocked?: () => boolean;
    /** Once this timer has run out, the page is due before the entry says so. */
    dueTimer?: string;
    /** Timers to clear once the home page shows no such event; nothing else would end them. */
    timersOverWithEvent?: string[];
    /** The entry for the list of events, read from the open tab. */
    readEntry: (event: EventRef, eventData: HHEventData | undefined) => EventEntry;
    /** The girls on trolls or champions to fight for now. Asked right after readEntry, with its entry. */
    readGirls?: (entry: EventEntry, eventData: HHEventData | undefined) => EventGirl[];
    /** Runs right after the entry is in the list and before the list is stored; starts collecting on the open tab. */
    onRead?: (entry: EventEntry) => void;
}

let kinds: readonly EventKind[] = [];

/** The order is the one in which the events of the home page are visited. */
export function setEventKinds(eventKinds: readonly EventKind[]): void {
    kinds = eventKinds;
}

export function getEventKinds(): readonly EventKind[] {
    return kinds;
}

/** The kind of an event by its id, undefined for one the script does not know. */
export function findEventKind(eventId: string): EventKind | undefined {
    return kinds.find(({ idPrefix }) => eventId.startsWith(idPrefix));
}

const isWanted = (kind: EventKind) => kind.isVisitWanted?.() ?? false;

/** Whether an event of this type stays on the list; true for a type without a switch. */
export function isEventTypeWanted(type: string): boolean {
    const kind = kinds.find((candidate) => candidate.type === type);
    return !kind?.isIgnoredUnlessWanted || isWanted(kind);
}

/** Whether the script reads an open tab of this kind. */
export function isEventReadable(kind: EventKind): boolean {
    return (!kind.isIgnoredUnlessWanted || isWanted(kind)) && (kind.isUnlocked?.() ?? true);
}

/** Whether the script goes to this event of its own accord. */
export function isEventVisitWanted(eventId: string): boolean {
    const kind = findEventKind(eventId);
    return kind !== undefined && isWanted(kind) && isEventReadable(kind);
}

/** Whether the event page has to be read: a wanted event that is new, or whose next look is due. */
export function isEventVisitDue(eventId: string): boolean {
    if (!isEventVisitWanted(eventId)) return false;
    const list = readEventList();
    if (!Object.prototype.hasOwnProperty.call(list, eventId)) return true;
    const entry = list[eventId];
    if (entry.isCompleted) return false;
    const dueTimer = findEventKind(eventId)?.dueTimer;
    return Number(entry.next_refresh) < nowMs() || (dueTimer !== undefined && checkTimerMustExist(dueTimer));
}
