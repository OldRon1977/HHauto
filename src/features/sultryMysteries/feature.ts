// feature.ts -- manifest of Sultry Mysteries. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import type { EventKind } from "../../mechanics/eventKinds";
import { readRunningEventIds } from "../../mechanics/eventRegistry";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { isWorkingGrid, refreshShop, workGrid } from "./act";
import { readEventEntry } from "./read";
import { autoOpenEnabled, shopRefreshEnabled } from "./state";
import { renderTimerRows } from "./ui";

const event: EventKind = {
    type: "sultryMysteries",
    idPrefix: "sm_event_",
    isVisitWanted: () => shopRefreshEnabled.read() || autoOpenEnabled.read(),
    isIgnoredUnlessWanted: true,
    isUnlocked: () => isFeatureUnlocked("sultryMysteries"),
    // Not eventSultryMysteryAutoOpen: the block works the grid and navigates
    // itself. Re-reading the event page for as long as that timer sat expired
    // started one click chain per tick.
    dueTimer: "eventSultryMysteryShopRefresh",
    // The keys are reset at the end of the event, so a pending check of them
    // is meaningless.
    timersOverWithEvent: ["eventSultryMysteryShopRefresh", "eventSultryMysteryAutoOpen"],
    readEntry: readEventEntry,
    onRead: refreshShop,
};

export const sultryMysteries = defineFeature({
    id: "sultryMysteries",
    summary: "Opens the grid of the Sultry Mysteries event and watches its shop.",
    event,
    block: {
        id: "handleSultryMysteries",
        minIntervalMs: 5_000,
        name: "Time to work the Sultry Mysteries grid.",
        action: "sultryMysteries",
        // A run keeps the slot even without the entry, so that nothing
        // navigates away between two opened squares.
        isReady: () => autoOpenEnabled.read() && isFeatureUnlocked("sultryMysteries")
            && checkTimer('eventSultryMysteryAutoOpen')
            && (isWorkingGrid() || readRunningEventIds("sultryMysteries").length > 0),
        execute: () => {
            const eventId = readRunningEventIds("sultryMysteries")[0];
            return eventId ? workGrid(eventId) : false;
        },
    },
    renderStatusRows: renderTimerRows,
});
