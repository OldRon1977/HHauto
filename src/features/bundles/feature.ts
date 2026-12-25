// feature.ts -- manifest of the free bundles.
//
// The shop popup offers free daily and periodic bundles. Claims them and sets
// the timer from the shortest countdown the popup shows.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer, getTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { collectFreeBundles } from "./act";
import { freeBundlesCollectEnabled } from "./state";

const isCollecting = () => ConfigHelper.getHHScriptVars("isEnabledFreeBundles", false) && freeBundlesCollectEnabled.read();

export const bundles = defineFeature({
    id: "bundles",
    summary: "Claims the free bundles of the shop.",
    block: {
        id: "handleFreeBundles",
        minIntervalMs: 5_000,
        name: "Time to go and check Free Bundles for collecting reward.",
        action: "bundle",
        requiresCompetition: true,
        isReady: () => isCollecting() && checkTimer("nextFreeBundlesCollectTime"),
        // Answers nothing on purpose: the pipeline takes that for busy.
        execute: collectFreeBundles,
    },
    timerRow: {
        labelId: "pinfoFreeBundles",
        timer: "nextFreeBundlesCollectTime",
        isShown: () => isCollecting() && getTimer("nextFreeBundlesCollectTime") !== -1,
    },
});
