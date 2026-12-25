// feature.ts -- manifest of the daily goals.
//
// The daily goals give potions, and the potions open chests. Claims the chests
// whose rewards are on the player's list, and all of them shortly before the
// goals change. Remembers the open goals for mechanics/pantheonDailyGoal.ts.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer, getTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { collectDailyGoals, rememberOpenGoalsOnce } from "./act";
import { dailyGoalsCollectEnabled } from "./state";
import { addMarks, addStyles } from "./ui";

const isCollecting = () => ConfigHelper.getHHScriptVars("isEnabledDailyGoals", false) && dailyGoalsCollectEnabled.read();

export const dailyGoals = defineFeature({
    id: "dailyGoals",
    summary: "Claims the chests of the daily goals and marks an open pantheon goal.",
    block: {
        id: "handleDailyGoals",
        minIntervalMs: 5_000,
        name: "Time to go and check daily Goals for collecting reward.",
        action: "dailyGoals",
        requiresCompetition: true,
        isReady: () => isCollecting() && checkTimer("nextDailyGoalsCollectTime"),
        execute: collectDailyGoals,
    },
    onPage: rememberOpenGoalsOnce,
    timerRow: {
        labelId: "pinfoDailyGoals",
        timer: "nextDailyGoalsCollectTime",
        isShown: () => isCollecting() && getTimer("nextDailyGoalsCollectTime") !== -1,
    },
    addMarks,
    addStyles,
});
