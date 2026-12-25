// feature.ts -- manifest of the Cumback Contest. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { EventKind } from "../../mechanics/eventKinds";
import { readGirlContestEntry } from "../../mechanics/girlContest";

const event: EventKind = {
    type: "cumback",
    idPrefix: "cumback_contest_",
    readEntry: (ref, eventData) => readGirlContestEntry(ref, eventData, "eventCumbackGoing"),
};

export const cumbackContests = defineFeature({
    id: "cumbackContests",
    summary: "Keeps track of the end of the Cumback Contest and whether its girls are won.",
    event,
});
