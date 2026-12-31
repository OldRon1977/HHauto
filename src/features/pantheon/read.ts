// read.ts -- what the decision to fight depends on.

import { checkTimer } from "../../core/timers/timers";
import { readEnergy } from "../../game/HeroHelper";
import { isAnyNormalBoosterActive } from "../../mechanics/equippedBoosters";
import { isPantheonDailyGoal } from "../../mechanics/pantheonDailyGoal";
import { readPlannedSpending } from "../../mechanics/paranoiaSpendings";
import type { FightConditions } from "./decide";
import { boostedOnlyEnabled, isRunOngoing, worshipRunThreshold, worshipThreshold } from "./state";

export function isBoosterMissing(): boolean {
    return boostedOnlyEnabled.read() && !isAnyNormalBoosterActive();
}

export function readFightConditions(): FightConditions {
    return {
        worship: readEnergy("worship"),
        threshold: worshipThreshold.read(),
        runThreshold: worshipRunThreshold.read(),
        isRunOngoing: isRunOngoing.read() === true,
        isTimerExpired: checkTimer("nextPantheonTime"),
        plannedSpending: readPlannedSpending("worship"),
        isBoosterMissing: isBoosterMissing(),
        hasDailyGoal: isPantheonDailyGoal(),
    };
}
