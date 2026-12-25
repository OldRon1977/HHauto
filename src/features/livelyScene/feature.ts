// feature.ts -- manifest of Lively Scene. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { collectOnPage, collectRewards } from "./act";
import { readEventEntry } from "./read";
import { livelySceneCollectAllEnabled, livelySceneCollectEnabled, livelySceneManualCollectAll } from "./state";
import { showCollectAllButton, showRewardIcons } from "./ui";

export const livelyScene = defineFeature({
    id: "livelyScene",
    summary: "Collects the rewards of the Lively Scene event.",
    readEventEntry,
    onEventRead: () => {
        collectOnPage();
    },
    isVisitWanted: () => livelySceneCollectEnabled.read() || livelySceneCollectAllEnabled.read()
        || livelySceneManualCollectAll.read(),
    showCollectAllButton: (getText, getTooltip) => {
        // The button takes every piece, so the time to the end does not matter.
        showCollectAllButton(getText, getTooltip, () => collectRewards(Infinity, true));
    },
    showOpenRewards: showRewardIcons,
    resumeCollecting: collectOnPage,
});
