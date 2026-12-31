// feature.ts -- manifest of the troll fights. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { leaveBattlePage } from "./afterFight";
import { fightOrRest, isFightReady, RECHECK_MS } from "./block";
import { takeFightStep } from "./fight";
import { isWaitingForEnergy } from "./state";
import { renderStatusRows } from "./ui";

export const troll = defineFeature({
    id: "troll",
    summary: "Chooses the troll to fight, for an event, a love raid, a quest or by the player's choice, and fights it.",
    block: {
        id: "handleTrollBattle",
        minIntervalMs: RECHECK_MS,
        name: "Time to fight a troll.",
        action: "troll",
        // The quest fights through takeFightStep, the block goes on from there.
        continuesAfter: ["quest"],
        requiresCompetition: true,
        isReady: isFightReady,
        execute: fightOrRest,
    },
    takeFightStep,
    isWaitingForEnergy: () => isWaitingForEnergy.read() === true,
    leaveBattlePage,
    renderStatusRows,
});
