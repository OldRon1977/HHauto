// feature.ts -- manifest of the salary. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { collectSalary } from "./act";
import { salaryCollectEnabled } from "./state";

const isCollecting = () => ConfigHelper.getHHScriptVars("isEnabledSalary", false) && salaryCollectEnabled.read();

export const salary = defineFeature({
    id: "salary",
    summary: "Collects the salary of the girls.",
    block: {
        id: "handleSalary",
        minIntervalMs: 5_000,
        name: "Time to collect the salary.",
        action: "salary",
        isReady: (context) => isCollecting()
            && context.currentPage === ConfigHelper.getHHScriptVars("pagesIDHome")
            && checkTimer("nextSalaryTime"),
        execute: collectSalary,
    },
    timerRow: { labelId: "pinfoSalary", timer: "nextSalaryTime", isShown: isCollecting },
});
