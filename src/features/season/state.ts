// state.ts -- the stored values of the season: the fight and collecting the
// rewards.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType, oneOfType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect, defineCollectList } from "../../mechanics/collectChoice";
import { LAST_TIER } from "./decide";

export const seasonEnabled = defineState({
    key: "Setting_autoSeason",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextSeasonTime") },
});

/** Whether only fights with a girl (or her skin) as reward count. The key is older than the choice. */
export const girlFocus = defineState({
    key: "Setting_autoSeasonIgnoreNoGirls",
    kind: "setting",
    type: oneOfType("off", "girl", "girlAndSkin"),
    default: "off",
    menu: { elementId: "seasonFocusSelector" },
});

export const displayPowerCalc = defineState({
    key: "Setting_seasonDisplayPowerCalc",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

/** The kisses to keep. */
export const kissThreshold = defineState({
    key: "Setting_autoSeasonThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "[0-9]" },
});

/** The kisses at which a run begins; 0 for no runs, one fight at a time. */
export const kissRunThreshold = defineState({
    key: "Setting_autoSeasonRunThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "10|[0-9]" },
});

export const maxTierEnabled = defineState({
    key: "Setting_autoSeasonMaxTier",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const maxTierNumber = defineState({
    key: "Setting_autoSeasonMaxTierNb",
    kind: "setting",
    type: numberType,
    default: LAST_TIER,
    menu: { pattern: "[1-7][0-9]|[1-9]" },
});

/** On: never a fight past the highest tier, whatever the girl focus says. */
export const isMaxTierHard = defineState({
    key: "Setting_autoSeasonMaxTierHard",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const boostedOnlyEnabled = defineState({
    key: "Setting_autoSeasonBoostedOnly",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const skipLowMojoEnabled = defineState({
    key: "Setting_autoSeasonSkipLowMojo",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

export const preferLowMojoEnabled = defineState({
    key: "Setting_autoSeasonPreferLowMojo",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** True from the first fight at the run threshold until the timer is set again. */
export const isRunOngoing = defineState({
    key: "Temp_SeasonHumanLikeRun",
    kind: "session",
    type: booleanType,
});

/** The end of the season, in SECONDS since 1970, for a new tab: the timers are those of one tab. */
export const seasonEndAtSeconds = defineState({
    key: "Temp_SeasonEndDate",
    kind: "cache",
    type: numberType,
    storage: "localStorage",
});

export const seasonCollectEnabled = defineState({
    key: "Setting_autoSeasonCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(seasonCollectables, "menuCollectableText");
            clearTimer("nextSeasonCollectTime");
        },
    },
});

export const seasonCollectAllEnabled = defineState({
    key: "Setting_autoSeasonCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const seasonCollectables = defineCollectList("Setting_autoSeasonCollectablesList");
