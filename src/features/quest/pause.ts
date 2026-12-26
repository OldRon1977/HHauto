// pause.ts -- when the main and the side quests are due, and their pause at the
// end of the released ones.

import { logHHAuto } from "../../core/log/log";
import { checkTimer, clearTimer, getSecondsLeft, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readMainQuestState, readOpenPath } from "../../game/questPage";
import type { MainQuestState } from "../../game/questPage";
import { questEnabled } from "../../mechanics/questNeeds";
import { endOfMainQuests, sideQuestsEnabled } from "./state";

const PAUSE_SECS = 86_400;
const MAIN_TIMER = "nextMainQuestAttempt";
const SIDE_TIMER = "nextSideQuestAttempt";

/** Older versions paused for a week. */
function dropWeekLongPause(timer: string): void {
    if (getSecondsLeft(timer) > PAUSE_SECS) {
        logHHAuto(`${timer} was set for a week by an older version, checking quests again now.`);
        clearTimer(timer);
    }
}

/**
 * Whether the game has moved past the end that was seen. Only changes in one
 * direction count, so that a value that differs between pages cannot end the
 * pause on every tick.
 */
function hasNewMainQuest(seen: MainQuestState, now: MainQuestState): boolean {
    return now.id_quest > seen.id_quest
        || (seen.current_url.includes("world") && now.current_url.startsWith("/quest/"));
}

export function isMainQuestDue(): boolean {
    if (!questEnabled.read()) return false;
    dropWeekLongPause(MAIN_TIMER);
    if (checkTimer(MAIN_TIMER)) return true;
    const seen = endOfMainQuests.read();
    const now = readMainQuestState();
    if (!seen || !now || !hasNewMainQuest(seen, now)) return false;
    logHHAuto(`New main quest released (quest ${seen.id_quest} -> ${now.id_quest}, ${now.current_url}), ending the pause.`);
    clearTimer(MAIN_TIMER);
    endOfMainQuests.clear();
    return true;
}

export function isSideQuestDue(): boolean {
    if (!ConfigHelper.getHHScriptVars("isEnabledSideQuest", false) || !sideQuestsEnabled.read()) return false;
    dropWeekLongPause(SIDE_TIMER);
    return checkTimer(SIDE_TIMER);
}

export function pauseMainQuests(): void {
    logHHAuto(`Main quest ${readOpenPath()} is finished and no next one is released, checking again in ${PAUSE_SECS / 3600} h.`);
    setTimer(MAIN_TIMER, PAUSE_SECS);
    const now = readMainQuestState();
    if (now) endOfMainQuests.write(now);
}

export function pauseSideQuests(): void {
    logHHAuto(`All released side quests are done, checking again in ${PAUSE_SECS / 3600} h.`);
    setTimer(SIDE_TIMER, PAUSE_SECS);
}
