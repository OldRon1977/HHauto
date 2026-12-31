// feature.ts -- manifest of Path of Attraction. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { PATH_OF_ATTRACTION_ID_PREFIX } from "../../game/pathOfAttractionPage";
import type { EventKind } from "../../mechanics/eventKinds";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { collectRewards, resumeCollecting } from "./act";
import { readEventEntry } from "./read";
import {
    PATH_OF_ATTRACTION_TYPE, pathOfAttractionCollectAllEnabled, pathOfAttractionCollectEnabled, pathOfAttractionManualCollectAll,
} from "./state";
import { hideClaimedRewards, showClubChampionButtons, showCollectAllButton, showRewardsBox } from "./ui";

const event: EventKind = {
    type: PATH_OF_ATTRACTION_TYPE,
    idPrefix: PATH_OF_ATTRACTION_ID_PREFIX,
    isVisitWanted: () => pathOfAttractionCollectEnabled.read() || pathOfAttractionCollectAllEnabled.read()
        || pathOfAttractionManualCollectAll.read(),
    isUnlocked: () => isFeatureUnlocked("pathOfAttraction"),
    readEntry: readEventEntry,
};

export const pathOfAttraction = defineFeature({
    id: "pathOfAttraction",
    summary: "Collects the reward tiers of the Path of Attraction event.",
    event,
    hideClaimedRewards,
    showOpenRewards: (getText) => {
        showRewardsBox(getText);
    },
    showCollectAllButton: (getText, getTooltip) => {
        // The button takes every tier, so the time to the end does not matter.
        showCollectAllButton(getText, getTooltip, () => collectRewards({ manual: true, collectAllDue: false }));
    },
    showClubChampionButtons,
    resumeCollecting,
});
