// state.ts -- the stored values of the troll fights.

import { defineState } from "../../core/state/defineState";
import { booleanType, jsonType, nullableType, numberType } from "../../core/state/stateTypes";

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

/** Whether the fights for a raid girl may use the energy to keep. */
export const raidIgnoresThreshold = defineState({
    key: "Setting_autoTrollLoveRaidByPassThreshold",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

// The same three for x50 are in mechanics/fightPurchase.ts.
export const x10Enabled = defineState({
    key: "Setting_useX10Fights",
    kind: "setting",
    type: booleanType,
    default: false,
    isSpending: true,
    menu: {},
});

/** Whether x10 is also for the girls of regular events and raids, not only for mythic ones. */
export const x10ForRegularEvents = defineState({
    key: "Setting_useX10FightsAllowNormalEvent",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** How many shards have to be missing for x10; null while the field is empty, which means never. */
export const x10MinShards = defineState<number | null>({
    key: "Setting_minShardsX10",
    kind: "setting",
    type: nullableType({ ...numberType, parse: Number }),
    default: 10,
    isValid: /^(\d)+$/,
    menu: {},
});

/** A run goes on until the energy is down to the threshold. */
export const isRunOngoing = defineState({
    key: "Temp_TrollHumanLikeRun",
    kind: "session",
    type: booleanType,
});

/** The fight energy before the last single fight. */
export const energyBeforeLastFight = defineState({
    key: "Temp_trollPoints",
    kind: "session",
    type: numberType,
});

/** The fight energy a fight was missing; 0 once there is a fight to do again. */
export const missingEnergy = defineState({
    key: "Temp_battlePowerRequired",
    kind: "session",
    type: numberType,
    default: 0,
});

/**
 * There would be a fight if there was energy. Meanwhile the pipeline does not
 * visit events: it would go to the event page again on every tick (#1700).
 */
export const isWaitingForEnergy = defineState({
    key: "Temp_trollWaitForEnergy",
    kind: "session",
    type: booleanType,
});

/** How many girls are left to win at each troll, troll 1 first. A slot nobody has filled is null. */
export const girlsLeftByTroll = defineState({
    key: "Temp_trollWithGirls",
    kind: "cache",
    type: jsonType((value): value is (number | null)[] =>
        Array.isArray(value) && value.every((item) => item === null || typeof item === "number")),
});
