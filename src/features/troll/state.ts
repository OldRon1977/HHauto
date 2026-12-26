// state.ts -- the stored values of the troll fights.

import { defineState } from "../../core/state/defineState";
import { booleanType, jsonType, numberType } from "../../core/state/stateTypes";

export const trollBattleEnabled = defineState({
    key: "Setting_autoTrollBattle",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** The entries of the troll choice that name no troll. */
export const FIRST_WITH_GIRLS = 98;
export const LAST_WITH_GIRLS = 99;

/** The troll to fight, FIRST_WITH_GIRLS, LAST_WITH_GIRLS, or 0 for the last open one. */
export const selectedTroll = defineState({
    key: "Setting_autoTrollSelectedIndex",
    kind: "setting",
    type: numberType,
    default: 0,
    isValid: /^([0-9]|[1-9][0-9])$/,
    menu: { elementId: "autoTrollSelector" },
});

/** The fight energy to keep. */
export const fightThreshold = defineState({
    key: "Setting_autoTrollThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: {},
});

/** The fight energy at which a run begins; 0 for no runs. */
export const fightRunThreshold = defineState({
    key: "Setting_autoTrollRunThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: {},
});

/** How many girls are left to win at each troll, troll 1 first. A slot nobody has filled is null. */
export const girlsLeftByTroll = defineState({
    key: "Temp_trollWithGirls",
    kind: "cache",
    type: jsonType((value): value is (number | null)[] =>
        Array.isArray(value) && value.every((item) => item === null || typeof item === "number")),
});
