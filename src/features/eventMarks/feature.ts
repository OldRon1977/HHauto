// feature.ts -- manifest of the event marks. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { GetText } from "../../core/feature/defineFeature";
import { hideOwnedGirls, markCompletedEvents, markGirls } from "./ui";

export const eventMarks = defineFeature({
    id: "eventMarks",
    summary: "Marks the girls to win on the event page, hides owned ones there and marks completed events on the home page.",
    onPage: (getText: GetText) => {
        markGirls(getText);
        hideOwnedGirls();
    },
    addMarks: markCompletedEvents,
});
