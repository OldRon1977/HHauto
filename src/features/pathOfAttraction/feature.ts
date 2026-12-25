// feature.ts -- manifest of Path of Attraction.
//
// A time-limited event with reward tiers and nothing to fight. The script
// claims the tiers on a visit to its tab of the event page. Reading the entry
// starts no collecting: the event parser runs behind the plusEvent switches,
// the page handler calls resumeCollecting whatever they say.

import { defineFeature } from "../../core/feature/defineFeature";
import { collectRewards, resumeCollecting } from "./act";
import { readEventEntry } from "./read";
import {
    pathOfAttractionCollectAllEnabled, pathOfAttractionCollectEnabled, pathOfAttractionManualCollectAll,
} from "./state";
import { hideClaimedRewards, showClubChampionButtons, showCollectAllButton, showRewardsBox } from "./ui";

export const pathOfAttraction = defineFeature({
    id: "pathOfAttraction",
    summary: "Collects the reward tiers of the Path of Attraction event.",
    readEventEntry,
    isVisitWanted: () => pathOfAttractionCollectEnabled.read() || pathOfAttractionCollectAllEnabled.read()
        || pathOfAttractionManualCollectAll.read(),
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
