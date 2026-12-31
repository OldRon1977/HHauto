// read.ts -- where the Boss Bang stands, from the open page and the event list.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import {
    findAddTeamLinks, findBangButton, findChestButtons, isBelowRequirements, isBossBangTabOpen, isPotionGoalReached,
    readReadyTeams,
} from "../../game/bossBangPage";
import { readDisplayedEventId } from "../../game/eventPage";
import {
    createEventEntry, EventEntry, EventRef, readEventList, readRunningEventIds, startEventEndTimer,
} from "../../mechanics/eventRegistry";
import { BossBangStep, chooseStep } from "./decide";
import { firstTeam, teamPageOpenedAtMs } from "./state";

// A team page the script opened and has not confirmed after this long is
// left to the player.
const TEAM_BUILD_MAX_MS = 10 * 60_000;

/** What the open event tab asks for next. */
export function readStep(): BossBangStep {
    return chooseStep({
        isBelowRequirements: isBelowRequirements(),
        hasChest: findChestButtons().length > 0,
        isPotionGoalReached: isPotionGoalReached(),
        hasEmptySlot: findAddTeamLinks().length > 0,
        hasBangButton: findBangButton().length > 0,
        readyTeams: readReadyTeams(),
    }, firstTeam.read());
}

/** Sets the timer to the end of the event and returns its entry. */
export function readEventEntry(event: EventRef): EventEntry {
    const secondsToRefresh = randomInterval(3600, 4000);
    const secondsLeft = startEventEndTimer('eventBossBangGoing', secondsToRefresh);
    const step = readStep();
    logHHAuto(step === 'blocked'
        ? "Boss bang: this account does not meet the requirements, skipping the event."
        : "Boss bang: next step " + step + ".");
    // Completed means nothing is left to do here this event: the chests are
    // claimed and no team can fight, or the account cannot take part.
    return createEventEntry(event, secondsLeft, secondsToRefresh, step === 'done' || step === 'blocked');
}

export function isMarkedCompleted(eventId: string): boolean {
    return readEventList()[eventId]?.isCompleted === true;
}

/** An event read from its page, not yet completed, not yet over. */
export function isEventRunning(): boolean {
    return Object.values(readEventList()).some(event => event?.type === 'bossBang' && !event.isCompleted
        && !(Number(event.seconds_before_end) < nowMs()));
}

/** The script opened the team page, not the player. */
export function isBuildingTeam(): boolean {
    const openedAtMs = teamPageOpenedAtMs.read() ?? 0;
    return openedAtMs > 0 && nowMs() - openedAtMs < TEAM_BUILD_MAX_MS;
}

/** The event to work on: the open tab, else the given one, else the first one known; "" for none. */
export function readTargetEventId(fallback = ''): string {
    const shownId = isBossBangTabOpen() ? readDisplayedEventId() : '';
    return shownId || fallback || readRunningEventIds('bossBang')[0] || '';
}
