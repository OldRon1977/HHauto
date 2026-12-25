// feature.ts -- manifest of the Cumback Contest. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { HHEventData } from "../../game/types/HHEventData";
import type { EventRef } from "../../mechanics/eventRegistry";
import { readGirlContestEntry } from "../../mechanics/girlContest";

export const cumbackContests = defineFeature({
    id: "cumbackContests",
    summary: "Keeps track of the end of the Cumback Contest and whether its girls are won.",
    readEventEntry: (event: EventRef, eventData: HHEventData | undefined) =>
        readGirlContestEntry(event, eventData, "eventCumbackGoing"),
});
