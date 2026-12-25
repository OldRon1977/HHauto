// TimeHelper.ts
//
// Time-related utilities: converting the game's localized timer strings
// (e.g. "2j 5h 30m" in French) to seconds, and the contest-safe-time logic
// that prevents spending energy too close to a contest end, with the text a
// timer shows while it waits for a contest. The timers themselves and the
// plain conversions are in core/timers.
//
// The game renders timers with locale-specific unit labels (h/m/s in
// English, j/h/m/s in French, etc.). convertTimeToInt() uses the
// labels of the page (game/timeUnitLabels.ts) to parse these back into
// seconds regardless of locale.
//
// Used by: AutoLoop (scheduling),
//          InfoService (display remaining times)

import { randomInterval } from "../core/random";
import { logHHAuto } from "../core/log/log";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK } from "../config/StorageKeys";
import { timeUnitLabels } from "../game/timeUnitLabels";
import { getStoredValue } from "../core/storage/storage";
import { toHHMMSS } from "../core/timers/duration";
import { getSecondsLeft, getTimer } from "../core/timers/timers";

export class TimeHelper {

    static getContestSafeTime(): number {
        if (getStoredValue(HHStoredVarPrefixKey + SK.waitforContest) !== "true") {
            return 0;
        }
        const safeTimeStr = getStoredValue(HHStoredVarPrefixKey + SK.safeSecondsForContest);
        let safeTime = safeTimeStr !== undefined ? Number(safeTimeStr) : 120;
        if (isNaN(safeTime) || safeTime < 0) safeTime = 120;
        return safeTime;
    }

    static canCollectCompetitionActive(): boolean
    {
        const safeTime = TimeHelper.getContestSafeTime();
        return getStoredValue(HHStoredVarPrefixKey + SK.waitforContest) !== "true" || !((getSecondsLeft('contestRemainingTime')-safeTime) < 0 && getSecondsLeft('nextContestTime') > 0);
    }

}

/** What the player reads for a timer: the time left, or why there is none. */
export function getTimeLeft(name: string)
{
    const timerWaitingCompet = ['nextPachinkoTime','nextPachinko2Time','nextPachinkoEquipTime','nextSeasonTime','nextLeaguesTime','nextChampionTime','nextClubChampionTime','nextLabyrinthTime','nextPentaDrillTime','nextPantheonTime'];
    if (getTimer(name) === -1)
    {
        if (!TimeHelper.canCollectCompetitionActive() && timerWaitingCompet.indexOf(name) >= 0)
        {
            return "Wait for contest";
        }
        return "No timer";
    }
    var diff=getSecondsLeft(name);
    if (diff<=0)
    {
        if (!TimeHelper.canCollectCompetitionActive() && timerWaitingCompet.indexOf(name) >= 0)
        {
            return "Wait for contest";
        }
        return "Time's up!";
    }
    return toHHMMSS(diff);
}

export function convertTimeToInt(remainingTimer: string, failSafe=true): number {
    let newTimer = 0;
    if (remainingTimer && remainingTimer.length > 0) {
        try{
            const splittedTime = remainingTimer.trim().split(' ');
            for (let i = 0; i < splittedTime.length; i++) {
                const timerSymbol = splittedTime[i].match(/[^0-9]+/)![0];
                switch (timerSymbol) {
                    case timeUnitLabels.days:
                        newTimer += parseInt(splittedTime[i])*86400;
                        break;
                    case timeUnitLabels.hours:
                        newTimer += parseInt(splittedTime[i])*3600;
                        break;
                    case timeUnitLabels.minutes:
                        newTimer += parseInt(splittedTime[i])*60;
                        break;
                    case timeUnitLabels.seconds:
                        newTimer += parseInt(splittedTime[i]);
                        break;
                    default:
                        logHHAuto('Timer symbol not recognized: ' + timerSymbol);
                }
            }
        } catch ({ errName, message }: any) {
            if (failSafe) {
                logHHAuto(`ERROR: occured, reset to 15min: ${errName}, ${message}`);
                newTimer = randomInterval(15 * 60, 17 * 60);
            } else {
                logHHAuto(`ERROR: occured, return -1: ${errName}, ${message}`);
                newTimer = -1;
            }
        }
    } else {
        if (failSafe) {
            logHHAuto('No valid timer definitions, reset to 15min');
            newTimer = randomInterval(15 * 60, 17 * 60);
        } else {
            logHHAuto('No valid timer definitions, return -1');
            newTimer = -1;
        }
    }
    return newTimer;
}


export function getLimitTimeBeforeEnd(){
    return Number(getStoredValue(HHStoredVarPrefixKey+SK.collectAllTimer)) * 3600;
}

/**
 * Delay for re-arming a collect-all timer. Rewards keep arriving inside the
 * final window -- a league fight can reach the next tier after the sweep --
 * so two points must not be skipped by a fixed delay:
 * - the opening of the window, while it lies ahead;
 * - a last sweep 10 to 15 minutes before the end, while there is time left
 *   for it. Inside those last 20 minutes the delay stays as it is, so the
 *   script does not look again every few minutes until the end.
 * An unknown or expired end (0) leaves the delay as it is.
 */
export function collectAllDelay(delay: number, secondsToEnd: number): number {
    if (secondsToEnd <= 0) return delay;
    const untilWindow = secondsToEnd - getLimitTimeBeforeEnd();
    if (untilWindow > 0) return Math.min(delay, untilWindow + randomInterval(60, 180));
    if (secondsToEnd > 20 * 60) return Math.min(delay, secondsToEnd - randomInterval(10 * 60, 15 * 60));
    return delay;
}
