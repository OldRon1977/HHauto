// read.ts -- what the decisions of the penta drill depend on.

import { randomInterval } from "../../core/random";
import { checkTimer } from "../../core/timers/timers";
import { readEnergy } from "../../game/HeroHelper";
import { PENTA_DRILL_PASS } from "../../game/pentaDrillPage";
import type { EnergyFightConditions } from "../../mechanics/energyFight";
import { isAnyNormalBoosterActive } from "../../mechanics/equippedBoosters";
import { readPlannedSpending } from "../../mechanics/paranoiaSpendings";
import { ownsPass } from "../../mechanics/rewardTrack";
import { countWithoutXp } from "./decide";
import {
    boostedOnlyEnabled, drillRunThreshold, drillThreshold, isRunOngoing, returnDelaySeconds,
    stopWithoutXpEnabled, teamXp, xpTrainingEnabled,
} from "./state";

export function isBoosterMissing(): boolean {
    return boostedOnlyEnabled.read() && !isAnyNormalBoosterActive();
}

/** Whether the player wants no fight with the girls the pre-battle page last showed. */
export function isStoppedWithoutXp(): boolean {
    const girls = teamXp.read();
    return xpTrainingEnabled.read() && stopWithoutXpEnabled.read() && girls !== undefined && countWithoutXp(girls) > 0;
}

export function readFightConditions(): EnergyFightConditions {
    return {
        energy: readEnergy("drill"),
        threshold: drillThreshold.read(),
        runThreshold: drillRunThreshold.read(),
        isRunOngoing: isRunOngoing.read() === true,
        isTimerExpired: checkTimer("nextPentaDrillTime"),
        // Stopped, the drills are kept even when they overflow.
        plannedSpending: isStoppedWithoutXp() ? 0 : readPlannedSpending("drill"),
        isBoosterMissing: isBoosterMissing(),
    };
}

export function isPassOwned(): boolean {
    return ownsPass(PENTA_DRILL_PASS);
}

/**
 * Random wait in ms before the return from the battle page, based on the
 * user-configured "PD Delay" seconds (3-20, default 6). The actual wait is a
 * random value between X and X+3 seconds to keep the timing human-like
 * (issue #1593 blank screens on slow connections).
 */
export function getActionDelayMs(): number {
    const DEFAULT_DELAY_S = 6;
    const raw = returnDelaySeconds.read();
    const delayS = Number.isInteger(raw) && raw >= 3 && raw <= 20 ? raw : DEFAULT_DELAY_S;
    return randomInterval(delayS * 1000, (delayS + 3) * 1000);
}
