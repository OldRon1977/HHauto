// feature.ts -- manifest of Double Penetration. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { DOUBLE_PENETRATION_ID_PREFIX } from "../../game/doublePenetrationPage";
import type { EventKind } from "../../mechanics/eventKinds";
import { collectAfterEntry, collectRewards } from "./act";
import { readEventEntry } from "./read";
import { doublePenetrationCollectAllEnabled, doublePenetrationCollectEnabled } from "./state";
import { showClubChampionButtons, showCollectAllButton, showRewardsBox } from "./ui";

const event: EventKind = {
    type: "doublePenetration",
    idPrefix: DOUBLE_PENETRATION_ID_PREFIX,
    isVisitWanted: () => doublePenetrationCollectEnabled.read() || doublePenetrationCollectAllEnabled.read(),
    dueTimer: "nextDpEventCollectTime",
    readEntry: readEventEntry,
    onRead: collectAfterEntry,
};

export const doublePenetration = defineFeature({
    id: "doublePenetration",
    summary: "Collects the reward tiers of the Double Penetration event.",
    event,
    showClubChampionButtons,
    showOpenRewards: (getText, getTooltip) => {
        showRewardsBox(getText);
        // The button takes every tier, so the time to the end does not matter.
        showCollectAllButton(getText, getTooltip, () => collectRewards(Infinity, true));
    },
});
