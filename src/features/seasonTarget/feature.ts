// feature.ts -- manifest of the season target. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { suspendForRest } from "./act";
import { tick } from "./fight";
import { readRunningTarget } from "./state";
import { renderStatusRow, showResult, showStartButton } from "./ui";

export const seasonTarget = defineFeature({
    id: "seasonTarget",
    summary: "Fights in the season until a number of wins or fights is reached.",
    takeover: {
        isActive: () => readRunningTarget() !== null,
        tick,
        suspendForRest,
    },
    showStartButton,
    onPage: showResult,
    renderStatusRows: renderStatusRow,
});
