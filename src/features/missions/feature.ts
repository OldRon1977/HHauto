// feature.ts -- manifest of the missions.
//
// Missions are time-based tasks that yield rewards. Starts the next mission,
// claims the rewards of ended ones, and sets the timer to the end of the
// running mission or to the arrival of new ones.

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
