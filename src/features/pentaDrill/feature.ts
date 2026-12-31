// feature.ts -- manifest of the penta drill. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer, getSecondsLeft, getTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findChosenMark } from "../../game/pentaDrillPage";
import { getLimitTimeBeforeEnd } from "../../mechanics/collectAllWindow";
import { canCollectCompetitionActive } from "../../mechanics/contestWait";
import { isFightDue } from "../../mechanics/energyFight";
import { collectRewards, fightOrWait, rememberEndOnce, returnToArena } from "./act";
import { readFightConditions } from "./read";
import { boostedOnlyEnabled, pentaDrillCollectAllEnabled, pentaDrillCollectEnabled, pentaDrillEnabled } from "./state";
import { chooseAndMarkOpponent, renderStatusRow, showRestoreButton, showRewardsBox } from "./ui";

const hasPentaDrill = () => ConfigHelper.getHHScriptVars("isEnabledPentaDrill", false) === true;

function isCollectDue(): boolean {
    if (!hasPentaDrill()) return false;
    const collectGate = checkTimer("nextPentaDrillCollectTime")
        && pentaDrillCollectEnabled.read()
        && canCollectCompetitionActive();
    // The final window does not wait for the next contest.
    const collectAllGate = pentaDrillCollectAllEnabled.read()
        && checkTimer("nextPentaDrillCollectAllTime")
        && (getTimer("pentaDrillRemainingTime") === -1
            || getSecondsLeft("pentaDrillRemainingTime") < getLimitTimeBeforeEnd());
    return collectGate || collectAllGate;
}

export const pentaDrill = defineFeature({
    id: "pentaDrill",
    summary: "Fights in the penta drill and collects its tier rewards.",
    blocks: {
        fight: {
            id: "handlePentaDrill",
            minIntervalMs: 2_000,
            name: "Time to check PentaDrill.",
            action: "pentaDrill",
            requiresCompetition: true,
            isReady: () => hasPentaDrill() && pentaDrillEnabled.read()
                && (checkTimer("nextPentaDrillTime") || isFightDue(readFightConditions())),
            execute: fightOrWait,
        },
        collect: {
            id: "handlePentaDrillCollect",
            minIntervalMs: 5_000,
            name: "Time to go and check PentaDrill for collecting reward.",
            action: "pentaDrill",
            isReady: isCollectDue,
            execute: collectRewards,
        },
    },
    isBoosterStatusNeeded: () => boostedOnlyEnabled.read(),
    showChosenOpponent: () => {
        if (findChosenMark().length === 0) chooseAndMarkOpponent();
    },
    showRestoreButton,
    leaveBattlePage: returnToArena,
    showOpenRewards: showRewardsBox,
    onPage: rememberEndOnce,
    renderStatusRows: renderStatusRow,
    timerRow: {
        labelId: "pinfoPentaDrillCollect",
        timer: "nextPentaDrillCollectAllTime",
        isShown: () => hasPentaDrill()
            && pentaDrillCollectAllEnabled.read()
            && getTimer("nextPentaDrillCollectAllTime") !== -1,
    },
});
