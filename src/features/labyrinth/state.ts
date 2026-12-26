// state.ts -- the switch of the labyrinth, its difficulties, the path strategy
// and the values of the team editor.

import { defineState } from "../../core/state/defineState";
import { booleanType, isRecord, jsonType, oneOfType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { LABY_PATH_STRATEGIES, LabyPathStrategy } from "./plannedPath";

/** The values of the difficulty setting. */
export const LABY_DIFFICULTY = { EASY: "0", NORMAL: "1", HARD: "2" } as const;

/** LabyrinthAuto, InfoService and the pipeline use it by its key. */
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

/** The script builds the team itself instead of the game's auto-fill. */
export const customTeamBuilderEnabled = defineState({
    key: "Setting_autoLabyCustomTeamBuilder",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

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
