// feature.ts -- manifest of the missions. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { runMissions } from "./act";
import { missionsEnabled } from "./state";
import { addStyles } from "./ui";

const isDoingMissions = () => ConfigHelper.getHHScriptVars("isEnabledMission", false) && missionsEnabled.read();

export const missions = defineFeature({
    id: "missions",
    summary: "Starts missions, claims their rewards and keeps the time at which to come back.",
    block: {
        id: "handleMissions",
        minIntervalMs: 5_000,
        name: "Time to do missions.",
        action: "mission",
        isReady: () => isDoingMissions() && checkTimer("nextMissionTime"),
        execute: runMissions,
    },
    timerRow: { labelId: "pinfoMission", timer: "nextMissionTime", isShown: isDoingMissions },
    addStyles,
});
