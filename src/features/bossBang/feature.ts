// feature.ts -- manifest of the Boss Bang. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { AutoLoopContext } from "../../core/scheduler/AutoLoopContext";
import { checkTimer, getTimer } from "../../core/timers/timers";
import { findChestButtons, findRewardPopupButton, isBattlePage, isBossBangTabOpen, isTeamPage } from "../../game/bossBangPage";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readRunningEventIds } from "../../mechanics/eventRegistry";
import { takeStep } from "./act";
import { isBuildingTeam, isEventRunning, isMarkedCompleted, readEventEntry, readStep, readTargetEventId } from "./read";
import { bossBangEnabled } from "./state";

const isInGame = () => ConfigHelper.getHHScriptVars("isEnabledBossBangEvent", false) === true;

/**
 * Asked again after every reload while the block holds the slot, so it has to
 * say yes on every page of a running event.
 */
function isStepDue(context: AutoLoopContext): boolean {
    if (!isInGame()) return false;
    const isTabOpen = isBossBangTabOpen();
    // Asks neither for the switch nor for the pause: the player may have
    // switched fighting off by then, and the chests are lost with the event.
    if (isTabOpen && (findChestButtons().length > 0 || findRewardPopupButton().length > 0)) return true;
    if (!bossBangEnabled.read()) return false;
    if (isBattlePage()) return true;
    if (isTeamPage()) return isBuildingTeam();
    if (!checkTimer('nextBossBangTime')) return false;
    if (isTabOpen) {
        const step = readStep();
        // A finished event once more, so that the step can mark it completed;
        // otherwise the event list keeps sending the run back here.
        return step === 'build' || step === 'fight' || !isMarkedCompleted(readTargetEventId());
    }
    // The home page only names events that are due for a visit; one that was
    // read already is in the list.
    return context.bossBangEventIDs.length > 0 || readRunningEventIds('bossBang').length > 0;
}

export const bossBang = defineFeature({
    id: "bossBang",
    summary: "Plays the Boss Bang event: builds the five teams, fights and claims the chests.",
    block: {
        id: "handleBossBangFight",
        minIntervalMs: 5_000,
        name: "Time to go on with the Boss Bang.",
        action: "bossBang",
        isReady: isStepDue,
        execute: (context: AutoLoopContext) => takeStep(context.bossBangEventIDs[0]),
    },
    readEventEntry,
    isVisitWanted: () => bossBangEnabled.read(),
    timerRow: {
        labelId: "pinfoBossBang",
        timer: "nextBossBangTime",
        isShown: () => isInGame() && bossBangEnabled.read() && getTimer("nextBossBangTime") !== -1 && isEventRunning(),
    },
});
