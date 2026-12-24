// TimerHelper.ts
//
// Manages named cooldown timers that prevent actions from running too
// frequently. Each timer is stored as a future timestamp (epoch ms)
// in the in-memory `Timers` object (persisted to storage as JSON).
//
// The AutoLoop checks timers before each action: e.g. "nextLeaguesTime"
// prevents league fights until energy regenerates. When a module
// performs an action, it calls setTimer("name", seconds) to schedule
// the next allowed run.
//
// Two check modes:
//   - checkTimer: returns true if timer is missing OR expired (safe default)
//   - checkTimerMustExist: returns true only if timer exists AND expired
//     (used when absence means "not yet initialized", not "ready")
//
// Used by: Every module (via AutoLoop), StartService (timer restoration)
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { TK } from "../config/StorageKeys";
import { setStoredValue } from "../core/storage/storage";
import { TimeHelper } from "./TimeHelper";

export let Timers: Record<string, any> = {};

export function setTimers(timer: any) {
    Timers = timer;
}

export function setTimer(name: string, seconds: number)
{
    var ND=nowMs() + seconds * 1000;
    Timers[name]=ND;
    setStoredValue(HHStoredVarPrefixKey+TK.Timers, JSON.stringify(Timers));
    logHHAuto(name+" set to "+TimeHelper.toHHMMSS(ND/1000-new Date(nowMs()).getTimezoneOffset()*60)+' ('+ TimeHelper.toHHMMSS(seconds)+')');
}


export function clearTimer(name: string)
{
    delete Timers[name];
    setStoredValue(HHStoredVarPrefixKey+TK.Timers, JSON.stringify(Timers));
}

export function checkTimer(name: string)
{
    if (!Timers[name] || Timers[name]<nowMs())
    {
        return true;
    }
    return false;
}

export function checkTimerMustExist(name: string)
{
    if (Timers[name] && Timers[name]<nowMs())
    {
        return true;
    }
    return false;
}

export function getTimer(name: string)
{
    if (!Timers[name])
    {
        return -1;
    }
    return Timers[name];
}

export function getSecondsLeft(name: string)
{
    if (!Timers[name])
    {
        return 0;
    }
    var result = Math.ceil(Timers[name]/1000)-Math.ceil(nowMs()/1000);
    if (result >0)
    {
        return result;
    }
    else
    {
        return 0;
    }
}

export function getTimeLeft(name: string)
{
    const timerWaitingCompet = ['nextPachinkoTime','nextPachinko2Time','nextPachinkoEquipTime','nextSeasonTime','nextLeaguesTime','nextChampionTime','nextClubChampionTime','nextLabyrinthTime','nextPentaDrillTime','nextPantheonTime'];
    if (!Timers[name])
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
    return TimeHelper.toHHMMSS(diff);
}