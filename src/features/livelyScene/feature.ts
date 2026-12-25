// feature.ts -- manifest of Lively Scene. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { EventKind } from "../../mechanics/eventKinds";
import { collectOnPage, collectRewards } from "./act";
import { readEventEntry } from "./read";
import { livelySceneCollectAllEnabled, livelySceneCollectEnabled, livelySceneManualCollectAll } from "./state";
import { showCollectAllButton, showRewardIcons } from "./ui";

const event: EventKind = {
    type: "livelyscene",
    idPrefix: "lively_scene_event_",
    isVisitWanted: () => livelySceneCollectEnabled.read() || livelySceneCollectAllEnabled.read()
        || livelySceneManualCollectAll.read(),
    dueTimer: "nextLivelySceneEventCollectTime",
    readEntry: readEventEntry,
    onRead: () => {
        collectOnPage();
    },
};

export const livelyScene = defineFeature({
    id: "livelyScene",
    summary: "Collects the rewards of the Lively Scene event.",
    event,
    showCollectAllButton: (getText, getTooltip) => {
        // The button takes every piece, so the time to the end does not matter.
        showCollectAllButton(getText, getTooltip, () => collectRewards(Infinity, true));
    },
    showOpenRewards: showRewardIcons,
    resumeCollecting: collectOnPage,
});
