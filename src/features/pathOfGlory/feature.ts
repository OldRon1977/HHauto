// feature.ts -- manifest of Path of Glory.
//
// A tiered event: claims the reward tiers. The flow is the one of
// mechanics/potionsPath.ts.

import { defineFeature } from "../../core/feature/defineFeature";
import { createPotionsPath } from "../../mechanics/potionsPath";
import { pogCollectables, pogCollectAllEnabled, pogCollectEnabled, pogEndAtSeconds } from "./state";

const path = createPotionsPath({
    label: "Path of Glory",
    shortLabel: "PoG",
    feature: "pathOfGlory",
    enabledVar: "isEnabledPoG",
    pageVar: "pagesIDPoG",
    tab: "pog_tab_container",
    homeTile: { tile: "path-of-glory", badgeId: "HHAutoPoGTimer", otherBadgeId: "scriptPogTime" },
    timers: { remaining: "PoGRemainingTime", collect: "nextPoGCollectTime", collectAll: "nextPoGCollectAllTime" },
    collectEnabled: pogCollectEnabled,
    collectAllEnabled: pogCollectAllEnabled,
    collectables: pogCollectables,
    endAtSeconds: pogEndAtSeconds,
});

export const pathOfGlory = defineFeature({
    id: "pathOfGlory",
    summary: "Collects the rewards of Path of Glory.",
    block: {
        id: "handlePoGCollect",
        minIntervalMs: 5_000,
        name: "Time to go and check Path of Glory for collecting reward.",
        action: "pog",
        isReady: path.isCollectDue,
        execute: path.collect,
    },
    onPage: path.rememberEndOnce,
    addMarks: path.showTimeLeftOnHomeTile,
    timerRow: {
        labelId: "pinfoPoGCollect",
        timer: "nextPoGCollectAllTime",
        isShown: path.isTimeShown,
    },
});
