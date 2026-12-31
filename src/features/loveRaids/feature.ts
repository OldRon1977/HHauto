// feature.ts -- manifest of the love raids. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { isAnyLoveRaidEnabled, isLoveRaidEnabled } from "../../mechanics/loveRaids";
import { handleRaidPage, visitRaidPage } from "./act";

export const loveRaids = defineFeature({
    id: "loveRaids",
    summary: "Reads the running love raids for the troll and season fights and plans the next look at them.",
    block: {
        id: "handleLoveRaid",
        minIntervalMs: 5_000,
        name: "Time to go and check raids.",
        action: "loveraid",
        requiresCompetition: true,
        isReady: () => isAnyLoveRaidEnabled() && checkTimer("nextLoveRaidTime"),
        execute: visitRaidPage,
    },
    onPage: handleRaidPage,
    timerRow: { labelId: "loveRaidTitle", timer: "nextLoveRaidTime", isShown: isLoveRaidEnabled },
});
