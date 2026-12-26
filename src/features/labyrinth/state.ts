// state.ts -- the settings of the labyrinth, the count of repeated draws and
// the reload of the team editor.

import { defineState } from "../../core/state/defineState";
import { booleanType, isRecord, jsonType, numberType, oneOfType, StateType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { LabyDrawState, parseLabyDrawState } from "./draws";
import { LABY_PATH_STRATEGIES, LabyPathStrategy } from "./plannedPath";

/** The values of the difficulty setting. */
export const LABY_DIFFICULTY = { EASY: "0", NORMAL: "1", HARD: "2" } as const;

export const labyrinthEnabled = defineState({
    key: "Setting_autoLabyrinth",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextLabyrinthTime") },
});

export const pathStrategy = defineState<LabyPathStrategy>({
    key: "Setting_autoLabyPath",
    kind: "setting",
    type: oneOfType<LabyPathStrategy>(...LABY_PATH_STRATEGIES),
    default: "off",
    menu: { elementId: "autoLabyPath" },
});

/** The place of the wanted difficulty in LABY_DIFFICULTY. */
export const difficultyIndex = defineState({
    key: "Setting_autoLabyDifficultyIndex",
    kind: "setting",
    type: numberType,
    default: 0,
    isValid: /^[0-9]$/,
    menu: { control: "selectedIndex", elementId: "autoLabyDifficulty" },
});

/** Sweeps a floor whenever the game offers it. */
export const sweepEnabled = defineState({
    key: "Setting_autoLabySweep",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** The script builds the team itself instead of the game's auto-fill. */
export const customTeamBuilderEnabled = defineState({
    key: "Setting_autoLabyCustomTeamBuilder",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

const recordType = jsonType(isRecord);
/** A damaged part of the value costs that part only. */
const drawStateType: StateType<LabyDrawState> = {
    parse: (text) => parseLabyDrawState(recordType.parse(text)),
    format: (state) => JSON.stringify(state),
    valueType: recordType.valueType,
};

/** Kind "session", like the timer the pause sets. */
export const drawState = defineState({ key: "Temp_labyrinthDraws", kind: "session", type: drawStateType });

const editorStuckType = jsonType((value): value is { reloadedAt: number } =>
    isRecord(value) && typeof value.reloadedAt === "number");

/**
 * When the team editor was reloaded for a disabled Validate (validateTeam.ts).
 * Kind "session": it has to survive that reload.
 */
export const editorReload = defineState({
    key: "Temp_labyrinthEditorStuck",
    kind: "session",
    type: editorStuckType,
});
