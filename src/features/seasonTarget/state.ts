// state.ts -- the stored value of the season target: a running target, or the
// result of one that has ended.

import { defineState } from "../../core/state/defineState";
import { isRecord, jsonType } from "../../core/state/stateTypes";
import type { SeasonTargetState } from "./decide";

const isTargetState = (value: unknown): value is SeasonTargetState =>
    isRecord(value) && typeof value.target === "number";

// sessionStorage: it has to survive the page loads of every fight, and belongs
// to the tab it was started in.
export const storedTarget = defineState({
    key: "Temp_seasonTarget",
    kind: "session",
    type: jsonType(isTargetState),
});

/** The running target; null when none runs or the stored one has ended. */
export function readRunningTarget(): SeasonTargetState | null {
    const state = storedTarget.read();
    return state && !state.ended ? state : null;
}
