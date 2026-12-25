// feature.ts -- manifest of the seasonal event.
//
// A time-limited event of several days: claims the reward tiers, the rank
// rewards and the free card, and sweeps every tier that is left in the final
// window.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer, getSecondsLeft, getTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getLimitTimeBeforeEnd } from "../../mechanics/collectAllWindow";
import { canCollectCompetitionActive } from "../../mechanics/contestWait";
import { collectFreeCard, collectRankRewards, collectRewards, rememberEndOnce } from "./act";
import { isEventActive } from "./read";
import { seasonalCollectAllEnabled, seasonalCollectEnabled, seasonalFreeCardEnabled } from "./state";
import { addPageStyles, hideClaimedRewards, showCollectAllButton, showRewardsBox } from "./ui";

const hasSeasonalEvent = () => ConfigHelper.getHHScriptVars("isEnabledSeasonalEvent", false);

function isCollectDue(): boolean {
    if (hasSeasonalEvent() !== true) return false;
    const collectGate = checkTimer("nextSeasonalEventCollectTime")
        && seasonalCollectEnabled.read()
        && canCollectCompetitionActive();
    // The final window does not wait for the next contest.
    const collectAllGate = seasonalCollectAllEnabled.read()
        && checkTimer("nextSeasonalEventCollectAllTime")
        && (getTimer("SeasonalEventRemainingTime") === -1
            || getSecondsLeft("SeasonalEventRemainingTime") < getLimitTimeBeforeEnd());
    return collectGate || collectAllGate;
}

export const seasonal = defineFeature({
    id: "seasonal",
    summary: "Collects the tier rewards, rank rewards and free card of the seasonal event.",
    blocks: {
        collect: {
            id: "handleSeasonalEventCollect",
            minIntervalMs: 5_000,
            name: "Time to go and check SeasonalEvent for collecting reward.",
            action: "seasonal",
            isReady: isCollectDue,
            execute: () => collectRewards(),
        },
        rankRewards: {
            id: "handleSeasonalRankCollect",
            minIntervalMs: 5_000,
            name: "Time to go and check SeasonalEvent for collecting rank reward.",
            action: "seasonal",
            requiresCompetition: true,
            isReady: () => hasSeasonalEvent() && seasonalCollectEnabled.read()
                && checkTimer("nextMegaEventRankCollectTime"),
            execute: collectRankRewards,
        },
        freeCard: {
            id: "handleSeasonalFreeCard",
            minIntervalMs: 5_000,
            name: "Time to go and check SeasonalEvent to buy free card.",
            action: "seasonal",
            requiresCompetition: true,
            isReady: () => hasSeasonalEvent() && seasonalFreeCardEnabled.read()
                && checkTimer("nextSeasonalCardCollectTime"),
            execute: collectFreeCard,
        },
    },
    hideClaimedRewards,
    showOpenRewards: (getText, getTooltip) => {
        showRewardsBox(getText);
        showCollectAllButton(getText, getTooltip, () => collectRewards(true));
    },
    onPage: () => {
        addPageStyles();
        rememberEndOnce();
    },
    timerRow: {
        labelId: "pinfoSeasonalEvent",
        timer: "nextSeasonalEventCollectAllTime",
        isShown: () => hasSeasonalEvent()
            && seasonalCollectAllEnabled.read()
            && getTimer("nextSeasonalEventCollectAllTime") !== -1
            && isEventActive(),
    },
});
