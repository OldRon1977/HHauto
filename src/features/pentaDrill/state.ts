// state.ts -- the stored values of the penta drill.

import { defineState } from "../../core/state/defineState";
import { booleanType, isRecord, jsonType, numberType, oneOfType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import type { PentaDrillTeam } from "../../game/pentaDrillPage";
import { askWhatToCollect, defineCollectList } from "../../mechanics/collectChoice";
import type { TeamXp } from "./decide";
import { LEVEL_CHOICES, RARITY_CHOICES, type LevelChoice, type RarityChoice } from "./teamBuild";

export const pentaDrillEnabled = defineState({
    key: "Setting_autoPentaDrill",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextPentaDrillTime") },
});

export const pentaDrillCollectEnabled = defineState({
    key: "Setting_autoPentaDrillCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(pentaDrillCollectables, "menuCollectableText");
            clearTimer("nextPentaDrillCollectTime");
        },
    },
});

export const pentaDrillCollectAllEnabled = defineState({
    key: "Setting_autoPentaDrillCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const pentaDrillCollectables = defineCollectList("Setting_autoPentaDrillCollectablesList");

/** The drills to keep. */
export const drillThreshold = defineState({
    key: "Setting_autoPentaDrillThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "[0-9]" },
});

/** The drills at which a run begins; 0 for no runs, one fight at a time. */
export const drillRunThreshold = defineState({
    key: "Setting_autoPentaDrillRunThreshold",
    kind: "setting",
    type: numberType,
    default: 0,
    menu: { pattern: "10|[0-9]" },
});

export const returnDelaySeconds = defineState({
    key: "Setting_autoPentaDrillDelay",
    kind: "setting",
    type: numberType,
    default: 6,
    isValid: /^(1[0-9]|20|[3-9])$/,
    menu: { pattern: "1[0-9]|20|[3-9]" },
});

export const boostedOnlyEnabled = defineState({
    key: "Setting_autoPentaDrillBoostedOnly",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

function lookAtTeamsAnew(): void {
    clearTimer("nextPentaDrillTime");
    clearTimer("nextPentaDrillBuildTime");
    lastSwap.clear();
}

/** Whether the script looks before each fight which girls gain experience. */
export const xpTrainingEnabled = defineState({
    key: "Setting_autoPentaDrillXp",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: lookAtTeamsAnew },
});

/** Needs xpTrainingEnabled, as do the next ones. */
export const awakenGirlsEnabled = defineState({
    key: "Setting_autoPentaDrillXpAwaken",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: lookAtTeamsAnew },
});

export const stopWithoutXpEnabled = defineState({
    key: "Setting_autoPentaDrillXpStop",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: lookAtTeamsAnew },
});

/** Whether the script puts others in place of the girls who gain no experience; the next two say whom. */
export const buildTeamsEnabled = defineState({
    key: "Setting_autoPentaDrillXpBuild",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: lookAtTeamsAnew },
});

export const rarityChoice = defineState<RarityChoice>({
    key: "Setting_autoPentaDrillXpRarity",
    kind: "setting",
    type: oneOfType<RarityChoice>(...RARITY_CHOICES),
    default: "mythicToCommon",
    menu: { onNewValue: lookAtTeamsAnew },
});

export const levelChoice = defineState<LevelChoice>({
    key: "Setting_autoPentaDrillXpLevel",
    kind: "setting",
    type: oneOfType<LevelChoice>(...LEVEL_CHOICES),
    default: "high",
    menu: { onNewValue: lookAtTeamsAnew },
});

/** When the script set out for the edit page of the teams. */
export const buildRequestedAtMs = defineState({
    key: "Temp_pentaDrillBuildRequestedAt",
    kind: "session",
    type: numberType,
});

/** The girls of the last automatic swap who had to go. */
export const lastSwap = defineState({
    key: "Temp_pentaDrillLastSwap",
    kind: "session",
    type: jsonType((value): value is { atMs: number; out: number[] } => isRecord(value) && Array.isArray(value.out)),
});

interface TeamKeep {
    /** The player's own teams. */
    original: PentaDrillTeam[];
    /** What the script has saved last, and what it replaced: whichever of them the game holds is not the player's. */
    saved: PentaDrillTeam[][];
}

/** By the id of the first team, which tells the accounts apart. */
export const teamKeeps = defineState({
    key: "Temp_pentaDrillTeamKeeps",
    kind: "persistent",
    type: jsonType((value): value is Record<string, TeamKeep> => isRecord(value)),
    survivesReset: true,
});

/** The girls of the teams as the pre-battle page last showed them. */
export const teamXp = defineState({
    key: "Temp_pentaDrillTeamXp",
    kind: "session",
    type: jsonType((value): value is TeamXp => isRecord(value) && Array.isArray(value.atCap)),
});

/** True from the first fight at the run threshold until the drills are down to the threshold. */
export const isRunOngoing = defineState({
    key: "Temp_PentaDrillHumanLikeRun",
    kind: "session",
    type: booleanType,
});
