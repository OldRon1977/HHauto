// feature.ts -- manifest of the season: fight and rewards. The rules are in
// README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer, getSecondsLeft, getTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getLimitTimeBeforeEnd } from "../../mechanics/collectAllWindow";
import { canCollectCompetitionActive } from "../../mechanics/contestWait";
import { isFightDue } from "../../mechanics/energyFight";
import { collectRewards, rememberEndOnce } from "./act";
import { fightOrWait, returnToArena } from "./fight";
import { isBetweenFights, readFightConditions } from "./read";
import { boostedOnlyEnabled, seasonCollectAllEnabled, seasonCollectEnabled, seasonEnabled } from "./state";
import { hideClaimedRewards, renderStatusRow, showChosenOpponent, showRewardsBox, showTimeLeftOnTile } from "./ui";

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
    summary: "Fights in the season and collects its tier rewards.",
    blocks: {
        fight: {
            id: "handleSeason",
            minIntervalMs: 2_000,
            name: "Time to check Season.",
            action: "season",
            requiresCompetition: true,
            isReady: () => hasSeason() && seasonEnabled.read()
                && (checkTimer("nextSeasonTime") || isFightDue(readFightConditions()) || isBetweenFights()),
            execute: fightOrWait,
        },
        collect: {
            id: "handleSeasonCollect",
            minIntervalMs: 5_000,
            name: "Time to go and check Season for collecting reward.",
            action: "season",
            isReady: isCollectDue,
            execute: collectRewards,
        },
    },
    isBoosterStatusNeeded: () => boostedOnlyEnabled.read(),
    showChosenOpponent,
    leaveBattlePage: returnToArena,
    renderStatusRows: renderStatusRow,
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
