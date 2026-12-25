// feature.ts -- manifest of the season rewards. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer, getSecondsLeft, getTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getLimitTimeBeforeEnd } from "../../mechanics/collectAllWindow";
import { canCollectCompetitionActive } from "../../mechanics/contestWait";
import { collectRewards, rememberEndOnce } from "./act";
import { seasonCollectAllEnabled, seasonCollectEnabled } from "./state";
import { hideClaimedRewards, showRewardsBox, showTimeLeftOnTile } from "./ui";

const hasSeason = () => ConfigHelper.getHHScriptVars("isEnabledSeason", false) === true;

function isCollectDue(): boolean {
    if (!hasSeason()) return false;
    const collectGate = checkTimer("nextSeasonCollectTime")
        && seasonCollectEnabled.read()
        && canCollectCompetitionActive();
    // The final window does not wait for the next contest.
    const collectAllGate = seasonCollectAllEnabled.read()
        && checkTimer("nextSeasonCollectAllTime")
        && (getTimer("SeasonRemainingTime") === -1
            || getSecondsLeft("SeasonRemainingTime") < getLimitTimeBeforeEnd());
    return collectGate || collectAllGate;
}

export const season = defineFeature({
    id: "season",
    summary: "Collects the tier rewards of the season.",
    blocks: {
        collect: {
            id: "handleSeasonCollect",
            minIntervalMs: 5_000,
            name: "Time to go and check Season for collecting reward.",
            action: "season",
            isReady: isCollectDue,
            execute: collectRewards,
        },
    },
    hideClaimedRewards,
    showOpenRewards: showRewardsBox,
    onPage: rememberEndOnce,
    addMarks: showTimeLeftOnTile,
    timerRow: {
        labelId: "pinfoSeasonCollect",
        timer: "nextSeasonCollectAllTime",
        isShown: () => hasSeason()
            && seasonCollectAllEnabled.read()
            && getTimer("nextSeasonCollectAllTime") !== -1,
    },
});
