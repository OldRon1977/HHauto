// feature.ts -- manifest of Path of Valor.
//
// A tiered event: claims the reward tiers. The flow is the one of
// mechanics/potionsPath.ts.

import { defineFeature } from "../../core/feature/defineFeature";
import { createPotionsPath } from "../../mechanics/potionsPath";
import { povCollectables, povCollectAllEnabled, povCollectEnabled, povEndAtSeconds } from "./state";

const path = createPotionsPath({
    label: "Path of Valor",
    shortLabel: "PoV",
    feature: "pathOfValor",
    enabledVar: "isEnabledPoV",
    pageVar: "pagesIDPoV",
    tab: "pov_tab_container",
    homeTile: { tile: "path-of-valor", badgeId: "HHAutoPoVTimer", otherBadgeId: "scriptPovTime" },
    timers: { remaining: "PoVRemainingTime", collect: "nextPoVCollectTime", collectAll: "nextPoVCollectAllTime" },
    collectEnabled: povCollectEnabled,
    collectAllEnabled: povCollectAllEnabled,
    collectables: povCollectables,
    endAtSeconds: povEndAtSeconds,
});

export const pathOfValor = defineFeature({
    id: "pathOfValor",
    summary: "Collects the rewards of Path of Valor.",
    block: {
        id: "handlePoVCollect",
        minIntervalMs: 5_000,
        name: "Time to go and check Path of Valor for collecting reward.",
        action: "pov",
        isReady: path.isCollectDue,
        execute: path.collect,
    },
    onPage: path.rememberEndOnce,
    addMarks: path.showTimeLeftOnHomeTile,
    timerRow: {
        labelId: "pinfoPoVCollect",
        timer: "nextPoVCollectAllTime",
        isShown: path.isTimeShown,
    },
});
