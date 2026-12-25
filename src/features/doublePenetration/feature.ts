// feature.ts -- manifest of Double Penetration. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { collectAfterEntry, collectRewards } from "./act";
import { readEventEntry } from "./read";
import { doublePenetrationCollectAllEnabled, doublePenetrationCollectEnabled } from "./state";
import { showClubChampionButtons, showCollectAllButton, showRewardsBox } from "./ui";

export const doublePenetration = defineFeature({
    id: "doublePenetration",
    summary: "Collects the reward tiers of the Double Penetration event.",
    readEventEntry,
    onEventRead: collectAfterEntry,
    isVisitWanted: () => doublePenetrationCollectEnabled.read() || doublePenetrationCollectAllEnabled.read(),
    showClubChampionButtons,
    showOpenRewards: (getText, getTooltip) => {
        showRewardsBox(getText);
        // The button takes every tier, so the time to the end does not matter.
        showCollectAllButton(getText, getTooltip, () => collectRewards(Infinity, true));
    },
});
