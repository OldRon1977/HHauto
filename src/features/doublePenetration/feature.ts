// feature.ts -- manifest of Double Penetration.
//
// A time-limited event with reward tiers and nothing to fight. The script
// claims the tiers on a visit to its tab of the event page.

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
