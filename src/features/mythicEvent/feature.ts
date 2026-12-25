// feature.ts -- manifest of the mythic event. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { getTimer } from "../../core/timers/timers";
import { mythicEventEnabled } from "../../mechanics/eventGirls";
import { readEventEntry, readEventGirls } from "./read";

export const mythicEvent = defineFeature({
    id: "mythicEvent",
    summary: "Follows the waves of the mythic event and names its girl for the troll fights.",
    readEventEntry,
    readEventGirls,
    isVisitWanted: () => mythicEventEnabled.read(),
    timerRow: {
        labelId: "mythicGirlNext",
        timer: "eventMythicNextWave",
        isShown: () => getTimer("eventMythicNextWave") !== -1,
    },
});
