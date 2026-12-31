// read.ts -- what the fight of the season and its rewards depend on.

import { checkTimer, getSecondsLeft } from "../../core/timers/timers";
import { readEnergy, readEnergyCap } from "../../game/HeroHelper";
import { readArenaOpponents } from "../../game/pageData";
import { readTier } from "../../game/seasonArenaPage";
import { SEASON_PASS } from "../../game/seasonPage";
import type { EnergyFightConditions } from "../../mechanics/energyFight";
import { isAnyNormalBoosterActive } from "../../mechanics/equippedBoosters";
import { readPlannedSpending } from "../../mechanics/paranoiaSpendings";
import { ownsPass } from "../../mechanics/rewardTrack";
import { judgeGirlReward, LAST_TIER } from "./decide";
import type { OpponentChoice, SeasonGirlReward } from "./decide";
import {
    boostedOnlyEnabled, isRunOngoing, kissRunThreshold, kissThreshold, preferLowMojoEnabled, skipLowMojoEnabled,
} from "./state";

export function isBoosterMissing(): boolean {
    return boostedOnlyEnabled.read() && !isAnyNormalBoosterActive();
}

export function readFightConditions(): EnergyFightConditions {
    return {
        energy: readEnergy("kiss"),
        threshold: kissThreshold.read(),
        runThreshold: kissRunThreshold.read(),
        isRunOngoing: isRunOngoing.read() === true,
        isTimerExpired: checkTimer("nextSeasonTime"),
        plannedSpending: readPlannedSpending("kiss"),
        isBoosterMissing: isBoosterMissing(),
    };
}

/**
 * The short pause between two fights of one session: a launched fight sets the
 * timer to about 5 s, a session ends with minutes. The block keeps its slot
 * through it (#1796: releasing it let another block navigate away mid-session).
 */
export function isBetweenFights(): boolean {
    const left = getSecondsLeft("nextSeasonTime");
    return left > 0 && left <= 15;
}

/** What the choice of the opponent depends on, apart from the opponents. */
export function readOpponentChoice(): OpponentChoice {
    return {
        isLastTierPassed: readTier() > LAST_TIER,
        isLowMojoPreferred: preferLowMojoEnabled.read(),
        isLowMojoSkipped: skipLowMojoEnabled.read(),
        kisses: readEnergy("kiss"),
        kissCap: readEnergyCap("kiss"),
    };
}

/** What the page's data says about the girl reward of an opponent. */
export function readOpponentGirlReward(opponentId: number | string): SeasonGirlReward {
    const opponents = readArenaOpponents();
    if (!Array.isArray(opponents)) return "unknown";
    const opponent = opponents.find(data => String(data?.player?.id_fighter) === String(opponentId));
    return judgeGirlReward(opponent?.rewards);
}

export function isPassOwned(): boolean {
    return ownsPass(SEASON_PASS);
}
