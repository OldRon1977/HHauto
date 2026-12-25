// feature.ts -- manifest of the regular event. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { plusEventEnabled } from "../../mechanics/eventGirls";
import { collectEventChest } from "./act";
import { readEventEntry, readEventGirls } from "./read";

export const plusEvent = defineFeature({
    id: "plusEvent",
    summary: "Names the girls of the regular event for the troll and champion fights and collects its chest.",
    readEventEntry,
    readEventGirls,
    onEventRead: collectEventChest,
    isVisitWanted: () => plusEventEnabled.read(),
});
