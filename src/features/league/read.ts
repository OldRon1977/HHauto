// read.ts -- the open fights against an opponent, their simulation and the
// stored list of simulated opponents.

import { nowMs } from "../../core/clock";
import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import type { KKLeagueOpponent } from "../../game/types/KKLeagueOpponent";
import { calculateBattleProbabilities, createBattlePlayers } from "../../mechanics/battleSimulation";
import type { BDSMSimu } from "../../mechanics/BDSMSimu";
import { calculateExpectedPoints } from "./decide";
import type { OpponentList } from "./decide";
import { oneFightEnabled, storedOpponents } from "./state";

export function countAvailableFights(opponent: KKLeagueOpponent): number {
    if (!opponent) return 0;
    if (oneFightEnabled.read()) return 1;
    // The JSON still carries match_history (a record keyed by id_fighter);
    // match_history_sorting is the sort value, a number. Only the DOM column
    // was renamed.
    const matchs = opponent.match_history[opponent.player.id_fighter];
    return matchs ? matchs.filter((match) => match == null).length : 0;
}

export function simulateOpponent(heroFighter: unknown, opponent: KKLeagueOpponent): BDSMSimu {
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
