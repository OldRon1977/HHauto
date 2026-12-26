// feature.ts -- manifest of the pachinko. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { takeDuePull } from "./act";
import { FREE_PULLS, isPullDue } from "./freePulls";
import { freePachinkoEnabled } from "./state";
import { renderTimerRows } from "./ui";

export const pachinko = defineFeature({
    id: "pachinko",
    summary: "Takes the free pulls of the great, mythic and equipment pachinko.",
    block: {
        id: "handlePachinko",
        minIntervalMs: 2_000,
        name: "Time to take a free Pachinko pull.",
        action: "pachinko",
        requiresCompetition: true,
        isReady: () => freePachinkoEnabled.read() && FREE_PULLS.some(isPullDue),
        execute: takeDuePull,
    },
    renderStatusRows: renderTimerRows,
});
