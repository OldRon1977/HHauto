// feature.ts -- manifest of the Kinky Cumpetition.
//
// A periodic competitive event with girls to win. The script only lists it with
// its end and whether every girl is won; it collects nothing.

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
