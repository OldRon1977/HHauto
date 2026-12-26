// feature.ts -- manifest of the team selection. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { refreshBlessings } from "./act";

export const team = defineFeature({
    id: "team",
    summary: "Keeps the blessings of the week, which the team selection weighs.",
    onHomePage: refreshBlessings,
});
