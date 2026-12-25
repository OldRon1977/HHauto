// state.ts -- the settings of the contest feature. The two settings of "wait
// for contest" stand in mechanics/contestWait.ts, because many features ask
// for them.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

export const contestCollectEnabled = defineState({
    key: "Setting_autoContest",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextContestCollectTime") },
});

export const compactEndedContestsEnabled = defineState({
    key: "Setting_compactEndedContests",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});
