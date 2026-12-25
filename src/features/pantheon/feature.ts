// feature.ts -- manifest of the pantheon.
//
// The pantheon is a ladder of temple fights paid with worship. Fights the next
// temple while there is worship to spend, for the player's switch or for a
// daily goal (mechanics/pantheonDailyGoal.ts), and otherwise sets the timer to
// the next worship.
//
// A fight takes three pages, one per run of the block: the pantheon, the
// temple's pre-battle page, and the battle, from where Module/GenericBattle.ts
// leads back.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { isPantheonDailyGoal } from "../../mechanics/pantheonDailyGoal";
import { fightOrWait } from "./act";
import { isTimeToFight } from "./decide";
import { readFightConditions } from "./read";
import { pantheonEnabled } from "./state";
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
    renderStatusRows: renderStatusRow,
});
