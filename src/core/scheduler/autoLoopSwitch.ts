// autoLoopSwitch.ts
//
// Temp_autoLoop: whether the auto-loop schedules its next tick. A navigation
// or an action that must not be interrupted switches it off, the loaded page
// switches it on again.
//
// Off does not stop a tick that is already scheduled, and on does not start
// the loop again once its last tick has ended: see Service/AutoLoopHold.ts
// and Service/AutoLoopResume.ts.
//
// The default is on: read() is true while nothing is stored, but
// getStoredValue gives undefined then, and a check for "true" takes that as
// off. The two agree once setDefaults has run.
import { defineState } from "../state/defineState";
import { booleanType } from "../state/stateTypes";

export const autoLoopEnabled = defineState({
    key: "Temp_autoLoop",
    kind: "session",
    type: booleanType,
    default: true,
});
