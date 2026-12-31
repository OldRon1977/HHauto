// feature.ts -- manifest of the stat buying. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { buyStats } from "./act";
import { statBuyingEnabled } from "./state";

export const heroStats = defineFeature({
    id: "heroStats",
    summary: "Buys stat points for the hero with the money above the reserve.",
    // The switch is asked here only: a running series finishes.
    onActiveStart: () => {
        if (statBuyingEnabled.read()) buyStats();
    },
});
