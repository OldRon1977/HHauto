// feature.ts -- manifest of the pantheon. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { isPantheonDailyGoal } from "../../mechanics/pantheonDailyGoal";
import { fightOrWait, returnToPantheon } from "./act";
import { isTimeToFight } from "./decide";
import { readFightConditions } from "./read";
import { boostedOnlyEnabled, pantheonEnabled } from "./state";
import { renderStatusRow } from "./ui";

export const pantheon = defineFeature({
    id: "pantheon",
    summary: "Fights the temples of the pantheon while there is worship to spend.",
    block: {
        id: "handlePantheon",
        minIntervalMs: 2_000,
        name: "Time to check Pantheon.",
        action: "pantheon",
        requiresCompetition: true,
        isReady: () => (pantheonEnabled.read() || isPantheonDailyGoal())
            && isFeatureUnlocked("pantheon")
            && (checkTimer("nextPantheonTime") || isTimeToFight(readFightConditions())),
        execute: fightOrWait,
    },
    isBoosterStatusNeeded: () => boostedOnlyEnabled.read(),
    leaveBattlePage: returnToPantheon,
    renderStatusRows: renderStatusRow,
});
