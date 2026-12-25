// feature.ts -- manifest of the Kinky Cumpetition. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { HHEventData } from "../../game/types/HHEventData";
import type { EventRef } from "../../mechanics/eventRegistry";
import { readGirlContestEntry } from "../../mechanics/girlContest";

export const kinkyCumpetition = defineFeature({
    id: "kinkyCumpetition",
    summary: "Keeps track of the end of the Kinky Cumpetition and whether its girls are won.",
    readEventEntry: (event: EventRef, eventData: HHEventData | undefined) =>
        readGirlContestEntry(event, eventData, "eventKinkyCumpetitionGoing"),
});
