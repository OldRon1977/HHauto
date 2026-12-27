// dueEvents.ts -- the events the last scan (eventScan.ts) found due for a visit.
// The loop scans once per tick, before the blocks are asked: the scan also
// tidies the event list and its timers, so the blocks must not repeat it.
//
// Used by: app/autoLoop.ts (stores them), app/eventParsing.ts, features/bossBang

/** The ids of the events due for a visit. */
export interface DueEvents {
    eventIDs: string[];
    /** The Boss Bang on the home page; it has a block of its own (features/bossBang). */
    bossBangEventIDs: string[];
}

let dueEvents: DueEvents = { eventIDs: [], bossBangEventIDs: [] };

export function rememberDueEvents(found: DueEvents): void {
    dueEvents = found;
}

export function readDueEvents(): DueEvents {
    return dueEvents;
}
