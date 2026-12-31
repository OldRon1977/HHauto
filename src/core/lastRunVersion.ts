// lastRunVersion.ts
//
// Temp_scriptversion: the script version that ran last in this browser. The
// start compares it with the installed one to notice an update, and writes the
// installed one before anything else reads it.
import { defineState } from "./state/defineState";
import { textType } from "./state/stateTypes";

export const lastRunVersion = defineState({
    key: "Temp_scriptversion",
    kind: "persistent",
    type: textType,
    default: "0",
});
