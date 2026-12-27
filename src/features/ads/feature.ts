// feature.ts -- manifest of the ads. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { closeHomeAdLater, isRewardInReach, takeRewardAd } from "./act";
import { rewardAdsEnabled } from "./state";
import { addStyles } from "./ui";

export const ads = defineFeature({
    id: "ads",
    summary: "Clicks the reward ads of the home page and keeps the other ads out of the way.",
    block: {
        id: "handleKobanAds",
        minIntervalMs: 5_000,
        name: "Time to check reward ads.",
        action: "ads",
        isReady: (context) => context.currentPage === ConfigHelper.getHHScriptVars("pagesIDHome")
            && rewardAdsEnabled.read()
            && checkTimer("nextAdsTime")
            && isRewardInReach(),
        execute: takeRewardAd,
    },
    onHomePage: closeHomeAdLater,
    addStyles,
});
