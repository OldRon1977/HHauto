// timers.ts
//
// Named cooldown timers that keep an action from running too often. A timer
// is a moment in the future (epoch ms), held in the in-memory `Timers` object
// and written to the storage as JSON on every change.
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
// What the player reads for a timer (getTimeLeft) depends on the contest
// setting and stays above core/, in mechanics/timeLeft.ts.
import { nowMs } from "../clock";
import { logHHAuto } from "../log/log";
import { defineState } from "../state/defineState";
import { jsonType } from "../state/stateTypes";
import { toHHMMSS } from "./duration";

// Only the outer shape is checked: a timer set with NaN is stored as null,
// and that one entry must not cost all the others.
const timersState = defineState({
    key: "Temp_Timers",
    kind: "session",
    type: jsonType((value): value is Record<string, number | null> =>
        typeof value === "object" && value !== null && !Array.isArray(value)),
});

export let Timers: Record<string, number | null> = {};

export function setTimers(timer: Record<string, number | null>) {
    Timers = timer;
}

/** Takes over the timers this tab stored before the page was loaded. */
export function restoreTimers(): void {
    const stored = timersState.read();
    if (stored) setTimers(stored);
}

export function setTimer(name: string, seconds: number)
{
    var ND=nowMs() + seconds * 1000;
    Timers[name]=ND;
    timersState.write(Timers);
    logHHAuto(name+" set to "+toHHMMSS(ND/1000-new Date(nowMs()).getTimezoneOffset()*60)+' ('+ toHHMMSS(seconds)+')');
}


export function clearTimer(name: string)
{
    delete Timers[name];
    timersState.write(Timers);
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
