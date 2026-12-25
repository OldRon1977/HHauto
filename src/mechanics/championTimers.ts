// championTimers.ts -- when to look at the champions and at the club champion
// again: nextChampionTime and nextClubChampionTime.
//
// Stands here and not in a feature because each of the two has to know the
// other: they share the tickets, and the player can have both looked at in one
// go.
//
// Declares the two switches and what the timers depend on.
// config/HHStoredVars.ts loads this file, so that they are registered whoever
// else imports it.

import { randomInterval } from "../core/random";
import { defineState } from "../core/state/defineState";
import { booleanType } from "../core/state/stateTypes";
import { clearTimer, getSecondsLeft, setTimer } from "../core/timers/timers";
import { alignTimer } from "./championTimers.pure";

export const championsEnabled = defineState({
    key: "Setting_autoChamps", kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer("nextChampionTime") },
});
export const clubChampionEnabled = defineState({
    key: "Setting_autoClubChamp", kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer("nextClubChampionTime") },
});
const alignTimersEnabled = defineState({
    key: "Setting_autoChampAlignTimer", kind: "setting", type: booleanType, default: false, menu: {},
});
/** The club champion has got all the tickets the player wants to spend on him. */
export const isClubTicketLimitReached = defineState({
    key: "Temp_clubChampLimitReached", kind: "session", type: booleanType, default: false,
});

export function setChampionTimer(seconds: number): void {
    // A club champion who gets no more tickets is not worth waiting for.
    const isAligned = alignTimersEnabled.read() && clubChampionEnabled.read() && !isClubTicketLimitReached.read();
    setTimer("nextChampionTime", isAligned ? alignTimer(seconds, getSecondsLeft("nextClubChampionTime")) : seconds);
}

export function setClubChampionTimer(seconds: number): void {
    const isAligned = alignTimersEnabled.read() && championsEnabled.read();
    setTimer("nextClubChampionTime", isAligned ? alignTimer(seconds, getSecondsLeft("nextChampionTime")) : seconds);
}

/** No ticket is left: the one who has noticed waits, and the other one too if it is switched on. */
export function waitForTickets(noticedBy: "champion" | "clubChampion"): void {
    const seconds = randomInterval(3600, 4000);
    if (noticedBy === "champion" || championsEnabled.read()) setTimer("nextChampionTime", seconds);
    if (noticedBy === "clubChampion" || clubChampionEnabled.read()) setTimer("nextClubChampionTime", seconds);
}
