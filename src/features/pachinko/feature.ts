// feature.ts -- manifest of the pachinko. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { takeDuePull } from "./act";
import { FREE_PULLS, isPullDue } from "./freePulls";
import { addStartButton } from "./orbPopup";
import { openChoiceByButton } from "./orbRun";
import { freePachinkoEnabled } from "./state";
import { renderTimerRows } from "./ui";

export const pachinko = defineFeature({
    id: "pachinko",
    summary: "Takes the free pulls of the great, mythic and equipment pachinko, and spends orbs when the player starts it.",
    block: {
        id: "handlePachinko",
        minIntervalMs: 2_000,
        name: "Time to take a free Pachinko pull.",
        action: "pachinko",
        requiresCompetition: true,
        isReady: () => freePachinkoEnabled.read() && FREE_PULLS.some(isPullDue),
        execute: takeDuePull,
    },
    showStartButton: (getText, getTooltip, popup) => {
        const tools = { getText, getTooltip, popup };
        addStartButton(tools, () => { openChoiceByButton(tools); });
    },
    renderStatusRows: renderTimerRows,
});
