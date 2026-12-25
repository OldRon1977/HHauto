// feature.ts -- manifest of the Kinky Cumpetition. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { EventKind } from "../../mechanics/eventKinds";
import { readGirlContestEntry } from "../../mechanics/girlContest";

const event: EventKind = {
    type: "kinky",
    idPrefix: "kinky_event_",
    readEntry: (ref, eventData) => readGirlContestEntry(ref, eventData, "eventKinkyCumpetitionGoing"),
};

export const kinkyCumpetition = defineFeature({
    id: "kinkyCumpetition",
    summary: "Keeps track of the end of the Kinky Cumpetition and whether its girls are won.",
    event,
});
