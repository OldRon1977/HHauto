// read.ts -- what the fight depends on, the opponents of the page, the open
// fights against one, their simulation and the stored list of simulated
// opponents.

import { nowMs } from "../../core/clock";
import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { NumberHelper } from "../../core/NumberHelper";
import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { HeroHelper, readEnergy } from "../../game/HeroHelper";
import { countLeagueRows, countRowLinks, readOpponentRows, readPageOpponents } from "../../game/leaguePage";
import type { FighterData } from "../../game/types/FighterTypes";
import type { KKLeagueOpponent } from "../../game/types/KKLeagueOpponent";
import { calculateBattleProbabilities, createBattlePlayers } from "../../mechanics/battleSimulation";
import type { BDSMSimu } from "../../mechanics/BDSMSimu";
import type { EnergyFightConditions } from "../../mechanics/energyFight";
import { isAnyNormalBoosterActive } from "../../mechanics/equippedBoosters";
import { readPlannedSpending } from "../../mechanics/paranoiaSpendings";
import { calculateExpectedPoints, orderOpponents, SORT_MODE } from "./decide";
import type { LeagueOpponent, OpponentList } from "./decide";
import {
    boostedOnlyEnabled, isRunOngoing, oneFightEnabled, runThreshold, sortMode, storedOpponents, threshold,
} from "./state";

export function isBoosterMissing(): boolean {
    return boostedOnlyEnabled.read() && !isAnyNormalBoosterActive();
}

export function readFightConditions(): EnergyFightConditions {
    return {
        energy: readEnergy("challenge"),
        threshold: threshold.read(),
        runThreshold: runThreshold.read(),
        isRunOngoing: isRunOngoing.read() === true,
        isTimerExpired: checkTimer("nextLeaguesTime"),
        plannedSpending: readPlannedSpending("challenge"),
        isBoosterMissing: isBoosterMissing(),
    };
}

function findHeroFighter(pageOpponents: KKLeagueOpponent[] | undefined): FighterData | undefined {
    const heroFighter = pageOpponents?.find((el) => String(el.player.id_fighter) === String(HeroHelper.getPlayerId()))?.player;
    if (!heroFighter) logHHAuto('Error, falback to not use powercalc');
    return heroFighter;
}

/**
 * The opponents of the page with an open fight, in the order the player has
 * chosen. With the calculated points the stored list is used and written anew.
 * Throws when an opponent is neither stored nor in the page's data.
 */
export function readOpponents(): LeagueOpponent[] {
    const sort = sortMode.read();
    if (debugEnabled.read()) logHHAuto(`Sorting method: ${sort}`);
    logHHAuto('Number of player in league:' + countLeagueRows() + '. Number of opponent not fought in league:' + countRowLinks());

    const isCalculated = sort === SORT_MODE.calculated;
    const stored = isCalculated ? readOpponentList() : undefined;
    const pageOpponents = readPageOpponents();
    const heroFighter = isCalculated ? findHeroFighter(pageOpponents) : undefined;
    let canSimulate = !!heroFighter;

    const opponents = readOpponentRows().map(({ opponentId, nickname }): LeagueOpponent => {
        // As texts: the link gives a text, the chances on the buttons store a number.
        const known = stored?.opponentsList.find((el) => String(el.opponent_id) === opponentId);
        if (known) return known;

        const opponent = pageOpponents?.find((el) => String(el.player.id_fighter) === opponentId);
        if (!opponent) throw new Error(`Opponent ${opponentId} is not in the page's data`);
        let simu = {} as BDSMSimu;
        let simuPoints = 0;
        if (canSimulate && heroFighter) {
            try {
                simu = simulateOpponent(heroFighter, opponent);
                simuPoints = Number(NumberHelper.nRounding(simu.expectedValue, 1, -1));
            } catch {
                logHHAuto("Error in simu for oppo " + opponentId + ", falback to not use powercalc");
                canSimulate = false;
            }
        }
        return { opponent_id: opponentId, nickname, power: opponent.power, simuPoints, simu };
    });

    const ordered = orderOpponents(opponents, canSimulate ? "points" : sort === SORT_MODE.power ? "power" : "page");
    if (stored) {
        logHHAuto('Save opponent list for later');
        saveOpponentList({ expirationDate: stored.expirationDate, opponentsList: ordered });
    }
    return ordered;
}

/** The open fights against the opponent, at most one when the player wants one at a time. */
export function countAvailableFights(opponent: KKLeagueOpponent | undefined): number {
    if (!opponent) return 0;
    // The JSON still carries match_history (a record keyed by id_fighter);
    // match_history_sorting is the sort value, a number. Only the DOM column
    // was renamed.
    const matchs = opponent.match_history[opponent.player.id_fighter];
    const open = matchs ? matchs.filter((match) => match == null).length : 0;
    return oneFightEnabled.read() ? Math.min(open, 1) : open;
}

export function simulateOpponent(heroFighter: FighterData, opponent: KKLeagueOpponent): BDSMSimu {
    const leaguePlayers = createBattlePlayers(heroFighter, opponent.player, true);
    const simu = calculateBattleProbabilities(leaguePlayers.player, leaguePlayers.opponent, debugEnabled.read());

    // calculateBattleProbabilities answers a simulation that throws with an
    // empty {} from its own try/catch. Indexing into that stub would throw
    // inside the un-awaited simulation of the list and leave every opponent
    // after it without a value, so a missing point distribution yields an
    // expectedValue of 0 and the caller decides.
    simu.expectedValue = calculateExpectedPoints(simu);
    return simu;
}

export function readOpponentList(): OpponentList {
    const list = storedOpponents.read() ?? { expirationDate: 0, opponentsList: [] };
    if (list.opponentsList.length === 0 || list.expirationDate < nowMs()) {
        // Only the storage is cleared: the caller still gets the opponents of
        // an expired list, so they are shown one more time.
        storedOpponents.clear();
        list.expirationDate = nowMs() + Number(ConfigHelper.getHHScriptVars("LeagueListExpirationSecs")) * 1000;
    } else {
        logHHAuto('Found valid opponent list in storage, reuse it');
    }
    return list;
}

export function saveOpponentList(list: OpponentList): void {
    storedOpponents.write(list);
}
