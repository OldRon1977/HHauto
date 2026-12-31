// debugMode.ts -- more detail in the log. No code writes the value: it is set
// by hand in the console, in sessionStorage.

import { defineState } from "../state/defineState";
import { booleanType } from "../state/stateTypes";

export const debugEnabled = defineState({ key: "Temp_Debug", kind: "session", type: booleanType, default: false });
