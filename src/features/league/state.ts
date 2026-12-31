// state.ts -- the stored values of the league: the fight and the opponent list.

import { defineState } from "../../core/state/defineState";
import { booleanType, isRecord, jsonType, numberType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import type { OpponentList } from "./decide";

export const leagueEnabled = defineState({
    key: "Setting_autoLeagues",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextLeaguesTime") },
});

/** On: fight on in the league to stay in, although that can lead to the next one. */
export const winCurrentAllowed = defineState({
    key: "Setting_autoLeaguesAllowWinCurrent",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** Collects the reward of a league that is over. */
export const leagueCollectEnabled = defineState({
    key: "Setting_autoLeaguesCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const boostedOnlyEnabled = defineState({
    key: "Setting_autoLeaguesBoostedOnly",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** The energy at which a run begins; 0 for no runs. */
export const runThreshold = defineState({
    key: "Setting_autoLeaguesRunThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "1[0-5]|[0-9]" },
});

/** The league to reach or to stay in, from 0. */
export const targetLeagueIndex = defineState({
    key: "Setting_autoLeaguesSelectedIndex",
    kind: "setting",
    type: numberType,
    default: 0,
    isValid: /^[0-9]$/,
    menu: { control: "selectedIndex", elementId: "autoLeaguesSelector" },
});

/** One of SORT_MODE in decide.ts. */
export const sortMode = defineState({
    key: "Setting_autoLeaguesSortIndex",
    kind: "setting",
    type: numberType,
    default: 1,
    isValid: /^[0-9]$/,
    menu: {
        control: "selectedIndex",
        elementId: "autoLeaguesSortMode",
        onNewValue: () => storedOpponents.clear(),
    },
});

/** The energy to keep. */
export const threshold = defineState({
    key: "Setting_autoLeaguesThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "1[0-4]|[0-9]" },
});

/** The league points one fight may bring, for the limits of the leagues. */
export const maxPointsPerFight = defineState({
    key: "Setting_autoLeaguesSecurityThreshold",
    kind: "setting",
    type: numberType,
    default: 40,
    menu: { pattern: "[0-9]+" },
});

/** True from the first fight at the run threshold on, until only the energy to keep is left. */
export const isRunOngoing = defineState({
    key: "Temp_LeagueHumanLikeRun",
    kind: "session",
    type: booleanType,
});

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
