// act.ts -- starts a mission, claims rewards and sets the mission timer.

import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    findEndGiftButtons,
    findMissionClaimButtons,
    findMissionStartButton,
    hasEndGift,
    readNewMissionsText,
} from "../../game/missionsPage";
import type { MissionData } from "../../game/missionsPage";
import { getPage } from "../../game/PageHelper";
import { gotoPage, safeReload } from "../../game/PageNavigationService";
import { convertTimeToInt } from "../../game/timerText";
import { canCollectCompetitionActive } from "../../mechanics/contestWait";
import { closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import { chooseMission } from "./decide";
import type { StartableMission } from "./decide";
import { readMissions } from "./read";
import type { MissionsOnPage } from "./read";
import { missionsCollectEnabled, missionsKobansFirstEnabled, missionsLongestFirstEnabled } from "./state";

/** True when the page is changing; the scheduler comes back on the next tick. */
function goToMissionsPage(): boolean {
    const missionsPage = ConfigHelper.getHHScriptVars("pagesIDMissions");
    if (getPage() === missionsPage) return false;
    logHHAuto("Navigating to missions page.");
    gotoPage(missionsPage);
    return true;
}

/** True when the missions could not be read as they are and the run ends here. */
function isRetryNeeded({ hasEndedOnPage, isIncomplete }: MissionsOnPage): boolean {
    if (hasEndedOnPage) gotoPage(ConfigHelper.getHHScriptVars("pagesIDMissions"), {}, randomInterval(300, 800));
    if (isIncomplete) setTimer('nextMissionTime', randomInterval(15 * 60, 20 * 60));
    // After an incomplete reading the timer has just been set, so the run goes
    // on with the missions that were read.
    if ((hasEndedOnPage || isIncomplete) && checkTimer('nextMissionTime')) {
        logHHAuto("Something went wrong, need to retry in 15secs.");
        setTimer('nextMissionTime', randomInterval(15, 30));
        return true;
    }
    return false;
}

function selectMission(missions: StartableMission[]): StartableMission {
    const preferences = {
        isKobansFirst: missionsKobansFirstEnabled.read(),
        isLongestFirst: missionsLongestFirstEnabled.read(),
    };
    try {
        return chooseMission(missions, preferences);
    } catch (error) {
        logHHAuto("Something went wrong, starting first mission in the list ", error);
        return missions[0];
    }
}

/** The mission that runs now, undefined when it has no start button. */
function startMission(missions: StartableMission[]): MissionData | undefined {
    const mission = selectMission(missions);
    logHHAuto(`Selected mission to be started (duration: ${mission.data.duration}sec):`);
    if (debugEnabled.read()) logHHAuto(mission);
    const startButton = findMissionStartButton(mission.element);
    if (startButton.length === 0) {
        logHHAuto("Something went wrong, no start button");
        setTimer('nextMissionTime', randomInterval(15, 30));
        return undefined;
    }
    startButton.trigger('click');
    // Written into the game's data on purpose: readMissions tells by it on the
    // next run without a reload that this mission is running. Whether the game
    // writes it too has not been measured.
    mission.data.remaining_time = Number(mission.data.duration);
    return mission.data;
}

function waitForMission(running: MissionData): void {
    logHHAuto("Mission ongoing waiting it ends.");
    if (checkTimer('nextMissionTime')) setTimer('nextMissionTime', running.remaining_time! + randomInterval(10, 20));
}

/** Without a mission to start or to wait for. Returns whether the script is busy. */
function waitForNewMissions(): boolean {
    logHHAuto("No missions detected...!");
    if (hasEndGift()) {
        const giftButton = findEndGiftButtons();
        if (giftButton.length > 0) {
            logHHAuto("Collecting gift.");
            giftButton.trigger('click');
        }
        else {
            logHHAuto("Refreshing to collect gift...");
            // safeReload waits for any in-flight game AJAX before the reload,
            // so an open POST is not cancelled (issue #1598).
            safeReload();
            return true;
        }
    }
    const time = readNewMissionsText();
    if (!time) {
        logHHAuto("New mission time was undefined... Setting it manually to 10min.");
        setTimer('nextMissionTime', randomInterval(10 * 60, 12 * 60));
    } else {
        setTimer('nextMissionTime', Number(convertTimeToInt(time)) + randomInterval(1, 5));
    }
    return false;
}

function handleMissionsPage(): boolean {
    // Asked before the missions are read and one is started.
    const canCollect = missionsCollectEnabled.read()
        && findMissionClaimButtons().length > 0
        && canCollectCompetitionActive();

    const missions = readMissions();
    const { startable } = missions;
    let { running } = missions;
    if (debugEnabled.read()) {
        logHHAuto("Missions parsed, mission list is:", startable);
        if (running) logHHAuto("Mission missionOngoing:", running);
    }
    if (isRetryNeeded(missions)) return true;

    if (startable.length > 0 && !running) {
        running = startMission(startable);
        if (!running) return true;
    }
    if (canCollect) {
        logHHAuto("Collecting finished mission's reward.");
        findMissionClaimButtons().first().trigger('click');
        return true;
    }
    if (running) {
        waitForMission(running);
        return true;
    }
    return waitForNewMissions();
}

/** Returns whether the script is busy. */
export function runMissions(): boolean {
    if (goToMissionsPage()) return true;
    try {
        logHHAuto("On missions page.");
        if (closeRewardPopupIfAny()) return true;
        return handleMissionsPage();
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR during mission run: ${message}, retry in 10min`);
        setTimer('nextMissionTime', randomInterval(10 * 60, 12 * 60));
        return false;
    }
}
