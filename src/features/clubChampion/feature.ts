// feature.ts -- manifest of the club champion. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { GetText } from "../../core/feature/defineFeature";
import type { AutoLoopContext } from "../../core/scheduler/AutoLoopContext";
import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { clubChampionEnabled } from "../../mechanics/championTimers";
import { shortenTimerOnce, takeStep } from "./act";

const isInGame = () => ConfigHelper.getHHScriptVars("isEnabledClubChamp", false) === true;

export const clubChampion = defineFeature({
    id: "clubChampion",
    summary: "Fights the club champion up to the number of tickets the player wants to spend.",
    block: {
        id: "handleClubChampion",
        minIntervalMs: 5_000,
        name: "Time to check on club champion!",
        action: "clubChampion",
        isReady: () => isInGame() && clubChampionEnabled.read() && checkTimer("nextClubChampionTime"),
        execute: (_context: AutoLoopContext, getText: GetText, getTooltip: GetText) => takeStep(getText, getTooltip),
    },
    onPage: shortenTimerOnce,
    timerRow: {
        labelId: "pinfoClubChamp",
        timer: "nextClubChampionTime",
        isShown: () => isInGame() && clubChampionEnabled.read(),
    },
});
