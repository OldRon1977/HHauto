/**
 * What the script does with events, with all its kinds of events registered as
 * at the start of the script. Loads the modules when called, so a spec that
 * resets the modules calls it after that.
 */
export function loadEventScript() {
    const { registerEventKinds } = require("../../src/app/eventKinds") as typeof import("../../src/app/eventKinds");
    const { checkNavigationAnswer, clearEventData } = require("../../src/mechanics/eventCleanup") as typeof import("../../src/mechanics/eventCleanup");
    const { findEventKind, isEventReadable, isEventVisitDue, isEventVisitWanted } = require("../../src/mechanics/eventKinds") as typeof import("../../src/mechanics/eventKinds");
    const { scanForDueEvents } = require("../../src/mechanics/eventScan") as typeof import("../../src/mechanics/eventScan");
    const { visitEvent } = require("../../src/mechanics/eventVisit") as typeof import("../../src/mechanics/eventVisit");
    registerEventKinds();
    return {
        checkNavigationAnswer,
        clearEventData,
        scanForDueEvents,
        visitEvent,
        isEventVisitDue,
        isEventVisitWanted,
        readEventType: (eventId: string) => findEventKind(eventId)?.type,
        /** Whether an open tab of this event would be read. */
        isEventReadable: (eventId: string) => {
            const kind = findEventKind(eventId);
            return kind !== undefined && isEventReadable(kind);
        },
    };
}
