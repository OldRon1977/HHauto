// energyChanges.ts -- what has happened to the energies since the last look.
//
// Spent points come off the plan for the paranoia rest (paranoiaSpendings.ts).
// Points refill one at a time, so two more at once were bought, by the player
// or the script: the feature then does not wait for its timer any longer.
//
// Declares the remembered points. config/HHStoredVars.ts loads this file, so
// that they are registered whoever else imports it.
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { isRecord, jsonType } from "../core/state/stateTypes";
import { clearTimer } from "../core/timers/timers";
import { ConfigHelper } from "../game/ConfigHelper";
import { readEnergy } from "../game/HeroHelper";
import { countPlannedSpending } from "./paranoiaSpendings";
import type { PlannedEnergy } from "./paranoiaSpendings";

interface TrackedEnergy {
    energy: PlannedEnergy;
    /** The game variable that says whether this game has the feature. */
    flag: string;
    /** What the log calls it and the timer that ends; none for troll and quest. */
    whenBought?: { name: string, timer: string };
}

const ENERGIES: TrackedEnergy[] = [
    { energy: "fight", flag: "isEnabledTrollBattle" },
    { energy: "quest", flag: "isEnabledQuest" },
    { energy: "challenge", flag: "isEnabledLeagues", whenBought: { name: "league", timer: "nextLeaguesTime" } },
    { energy: "kiss", flag: "isEnabledSeason", whenBought: { name: "season", timer: "nextSeasonTime" } },
    { energy: "worship", flag: "isEnabledPantheon", whenBought: { name: "Pantheon", timer: "nextPantheonTime" } },
    { energy: "drill", flag: "isEnabledPentaDrill", whenBought: { name: "Penta Drill", timer: "nextPentaDrillTime" } },
];

const lastSeenPoints = defineState({
    key: "Temp_CheckSpentPoints",
    kind: "session",
    type: jsonType((value): value is Record<string, number> =>
        isRecord(value) && Object.values(value).every((points) => typeof points === "number")),
});

/** Compares the energies with the last call and remembers them for the next. */
export function trackEnergies(): void {
    const before = lastSeenPoints.read();
    const tracked = ENERGIES.filter(({ flag }) => ConfigHelper.getHHScriptVars(flag, false))
        .map((entry) => ({ ...entry, points: readEnergy(entry.energy) }));
    lastSeenPoints.write(Object.fromEntries(tracked.map(({ energy, points }) => [energy, points])));

    for (const { energy, points, whenBought } of tracked) {
        const pointsBefore = before?.[energy];
        if (pointsBefore === undefined) continue;
        if (points < pointsBefore) countPlannedSpending(energy, pointsBefore - points);
        if (whenBought && points > pointsBefore + 1) {
            logHHAuto(`Seems ${whenBought.name} point bought, resetting timer.`);
            clearTimer(whenBought.timer);
        }
    }
}
