// eventParsing.ts -- visits the event pages that are due, so that the features
// find their events in the list (mechanics/eventRegistry.ts).
import { troll } from "../features/troll/feature";
import { ConfigHelper } from "../game/ConfigHelper";
import { readDueEvents } from "../mechanics/dueEvents";
import { chooseEventToVisit } from "../mechanics/eventRegistry";
import { visitEvent } from "../mechanics/eventVisit";
import type { AppBlock } from "./AppBlock";

export const eventParsing: AppBlock = {
    id: "handleEventParsing",
    minIntervalMs: 2_000,
    action: "parseEvents",
    isReady: () =>
        ConfigHelper.getHHScriptVars("isEnabledEvents", false) === true
        // The troll fight needs the same event data while it waits. Going to
        // the event page on every tick then collided with the league, and the
        // script went back and forth between the two pages (#1700, #1708).
        && !troll.isWaitingForEnergy()
        // Once visited, an event is in the list and due only when its entry
        // says so, so there is no visit on every tick.
        && chooseEventToVisit(readDueEvents().eventIDs) !== undefined,
    execute: async () => {
        const eventId = chooseEventToVisit(readDueEvents().eventIDs);
        if (eventId) await visitEvent(eventId);
    },
};
