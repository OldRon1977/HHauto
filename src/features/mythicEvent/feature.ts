// feature.ts -- manifest of the mythic event. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { getTimer } from "../../core/timers/timers";
import { mythicEventEnabled } from "../../mechanics/eventGirls";
import type { EventKind } from "../../mechanics/eventKinds";
import { readEventEntry, readEventGirls } from "./read";

const event: EventKind = {
    type: "mythic",
    idPrefix: "mythic_event_",
    isVisitWanted: () => mythicEventEnabled.read(),
    isIgnoredUnlessWanted: true,
    dueTimer: "eventMythicNextWave",
    readEntry: readEventEntry,
    readGirls: readEventGirls,
};

export const mythicEvent = defineFeature({
    id: "mythicEvent",
    summary: "Follows the waves of the mythic event and names its girl for the troll fights.",
    event,
    timerRow: {
        labelId: "mythicGirlNext",
        timer: "eventMythicNextWave",
        isShown: () => getTimer("eventMythicNextWave") !== -1,
    },
});
