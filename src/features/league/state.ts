// state.ts -- the stored values of the opponent list of the league.

import { defineState } from "../../core/state/defineState";
import { booleanType, isRecord, jsonType, numberType } from "../../core/state/stateTypes";
import type { OpponentList } from "./decide";

export const listPowerCalcEnabled = defineState({
    key: "Setting_leagueListDisplayPowerCalc",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => storedOpponents.clear() },
});

export const oneFightEnabled = defineState({
    key: "Setting_autoLeaguesForceOneFight",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** 1 while the beaten opponents are hidden, else 0. */
export const beatenHidden = defineState({
    key: "Temp_hideBeatenOppo",
    kind: "session",
    type: numberType,
    default: 0,
    storage: "Storage()",
});

export const storedOpponents = defineState({
    key: "Temp_LeagueOpponentList",
    kind: "cache",
    type: jsonType((value): value is OpponentList =>
        isRecord(value) && typeof value.expirationDate === "number" && Array.isArray(value.opponentsList)),
});
