// feature.ts -- manifest of Sultry Mysteries. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { readRunningEventIds } from "../../mechanics/eventRegistry";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { isWorkingGrid, refreshShop, workGrid } from "./act";
import { readEventEntry } from "./read";
import { autoOpenEnabled, shopRefreshEnabled } from "./state";
import { renderTimerRows } from "./ui";

export const sultryMysteries = defineFeature({
    id: "sultryMysteries",
    summary: "Opens the grid of the Sultry Mysteries event and watches its shop.",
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
    readEventEntry,
    onEventRead: refreshShop,
    isVisitWanted: () => shopRefreshEnabled.read() || autoOpenEnabled.read(),
    renderStatusRows: renderTimerRows,
});
