// state.ts -- the switch of the labyrinth.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

/** LabyrinthAuto, InfoService and the pipeline use it by its key. */
export const labyrinthEnabled = defineState({
    key: "Setting_autoLabyrinth",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextLabyrinthTime") },
});
