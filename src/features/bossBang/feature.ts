// feature.ts -- manifest of the Boss Bang. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { AutoLoopContext } from "../../core/scheduler/AutoLoopContext";
import { checkTimer, getTimer } from "../../core/timers/timers";
import { findChestButtons, findRewardPopupButton, isBattlePage, isBossBangTabOpen, isTeamPage } from "../../game/bossBangPage";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readDisplayedEventId } from "../../game/eventPage";
import { readDueEvents } from "../../mechanics/dueEvents";
import type { EventKind } from "../../mechanics/eventKinds";
import { readEventList, readRunningEventIds } from "../../mechanics/eventRegistry";
import { visitEvent } from "../../mechanics/eventVisit";
import { takeStep } from "./act";
import { isBuildingTeam, isEventRunning, isMarkedCompleted, readEventEntry, readStep, readTargetEventId } from "./read";
import { bossBangEnabled } from "./state";

const event: EventKind = {
    type: "bossBang",
    idPrefix: "boss_bang_event_",
    isVisitWanted: () => bossBangEnabled.read(),
    isIgnoredUnlessWanted: true,
    // nextBossBangTime is a back-off for a step that cannot go on, and nothing
    // sets it again once the event is gone. The status panel would go on
    // saying "Time's up!" for an event that does not exist.
    timersOverWithEvent: ["nextBossBangTime", "eventBossBangGoing"],
    readEntry: readEventEntry,
};

const isInGame = () => ConfigHelper.getHHScriptVars("isEnabledBossBangEvent", false) === true;

/** The open tab is a Boss Bang the event list does not know yet. */
function isOpenTabUnread(): boolean {
    if (!isBossBangTabOpen()) return false;
    const eventId = readDisplayedEventId();
    return eventId !== '' && !Object.prototype.hasOwnProperty.call(readEventList(), eventId);
}

function isVisitDue(context: AutoLoopContext): boolean {
    if (!isInGame() || !bossBangEnabled.read()) return false;
    const isOnEventPage = context.currentPage === ConfigHelper.getHHScriptVars("pagesIDEvent");
    return (readDueEvents().bossBangEventIDs.length > 0 && !isOnEventPage) || isOpenTabUnread();
}

/**
 * Asked again after every reload while the block holds the slot, so it has to
 * say yes on every page of a running event.
 */
function isStepDue(): boolean {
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
    return readDueEvents().bossBangEventIDs.length > 0 || readRunningEventIds('bossBang').length > 0;
}

export const bossBang = defineFeature({
    id: "bossBang",
    summary: "Plays the Boss Bang event: builds the five teams, fights and claims the chests.",
    event,
    blocks: {
        read: {
            id: "handleBossBangParse",
            minIntervalMs: 5_000,
            name: "Going to parse boss bang event.",
            action: "event",
            requiresAutoLoop: false,
            isReady: isVisitDue,
            execute: () => visitEvent(readDueEvents().bossBangEventIDs[0]),
        },
        play: {
            id: "handleBossBangFight",
            minIntervalMs: 5_000,
            name: "Time to go on with the Boss Bang.",
            action: "bossBang",
            isReady: isStepDue,
            execute: () => takeStep(readDueEvents().bossBangEventIDs[0]),
        },
    },
    timerRow: {
        labelId: "pinfoBossBang",
        timer: "nextBossBangTime",
        isShown: () => isInGame() && bossBangEnabled.read() && getTimer("nextBossBangTime") !== -1 && isEventRunning(),
    },
});
