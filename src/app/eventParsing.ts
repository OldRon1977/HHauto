// eventParsing.ts -- visits the event pages that are due, so that the features
// find their events in the list (mechanics/eventRegistry.ts).
import { troll } from "../features/troll/feature";
import { ConfigHelper } from "../game/ConfigHelper";
import { chooseEventToVisit } from "../mechanics/eventRegistry";
import { visitEvent } from "../mechanics/eventVisit";
import type { AppBlock } from "./AppBlock";

export const eventParsing: AppBlock = {
    id: "handleEventParsing",
    minIntervalMs: 2_000,
    action: "parseEvents",
    isReady: ({ eventIDs }) =>
        ConfigHelper.getHHScriptVars("isEnabledEvents", false) === true
        // The troll fight needs the same event data while it waits. Going to
        // the event page on every tick then collided with the league, and the
        // script went back and forth between the two pages (#1700, #1708).
        && !troll.isWaitingForEnergy()
        // eventIDs are the due events the page scan has found (eventScan.ts).
        // Once visited, an event is in the list and due only when its entry
        // says so, so there is no visit on every tick.
        && chooseEventToVisit(eventIDs) !== undefined,
    execute: async ({ eventIDs }) => {
        const eventId = chooseEventToVisit(eventIDs);
        if (eventId) await visitEvent(eventId);
    },
};
