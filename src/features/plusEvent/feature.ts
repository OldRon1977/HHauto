// feature.ts -- manifest of the regular event. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { plusEventEnabled } from "../../mechanics/eventGirls";
import type { EventKind } from "../../mechanics/eventKinds";
import { collectEventChest } from "./act";
import { readEventEntry, readEventGirls } from "./read";

const event: EventKind = {
    type: "event",
    idPrefix: "event_",
    isVisitWanted: () => plusEventEnabled.read(),
    isIgnoredUnlessWanted: true,
    readEntry: readEventEntry,
    readGirls: readEventGirls,
    onRead: collectEventChest,
};

export const plusEvent = defineFeature({
    id: "plusEvent",
    summary: "Names the girls of the regular event for the troll and champion fights and collects its chest.",
    event,
});
