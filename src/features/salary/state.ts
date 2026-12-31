// state.ts -- the settings of the salary.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

// Only an empty text gives the default: "0" counts as 0, and an unreadable text
// is NaN and never collects.
const minimumType = { ...numberType, parse: (text: string) => text === "" ? undefined : Number(text) };

export const salaryCollectEnabled = defineState({
    key: "Setting_autoSalary",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextSalaryTime") },
});

/** The salary is collected when it is above this. */
export const minSalary = defineState({
    key: "Setting_autoSalaryMinSalary",
    kind: "setting",
    type: minimumType,
    default: 20000,
    menu: { hasThousandsSeparators: true, onNewValue: () => clearTimer("nextSalaryTime") },
});
