// state.ts -- the switch of the labyrinth, its difficulties and the path strategy.

import { defineState } from "../../core/state/defineState";
import { booleanType, oneOfType } from "../../core/state/stateTypes";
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
