// feature.ts -- manifest of the team selection. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { refreshBlessings } from "./act";
import { showScrollHint } from "./scrollHint";
import { showSelectionButton } from "./teamSelection";

export const team = defineFeature({
    id: "team",
    summary: "Keeps the blessings of the week, which the team selection weighs, and gives a team the grades, levels and skills it needs.",
    onHomePage: refreshBlessings,
    /** On the team list, once per page load. */
    showScrollHint,
    /** On the edit-team page, on every tick. */
    showSelectionButton,
});
