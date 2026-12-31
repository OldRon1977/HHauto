// feature.ts -- manifest of the league: fight and opponent list. The rules are
// in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { isFightDue } from "../../mechanics/energyFight";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { SORT_MODE } from "./decide";
import { fightOrWait, returnToLeague } from "./fight";
import { readFightConditions } from "./read";
import { boostedOnlyEnabled, leagueEnabled, listPowerCalcEnabled, sortMode, storedOpponents } from "./state";
import { renderStatusRow, showOpponentTools } from "./ui";

export const league = defineFeature({
    id: "league",
    summary: "Fights in the league, shows the chances against the opponents and sorts and filters their list.",
    onStart: () => {
        // The stored list is big and nothing reads it with both switched off.
        if (!listPowerCalcEnabled.read() && sortMode.read() !== SORT_MODE.calculated) storedOpponents.clear();
    },
    block: {
        id: "handleLeague",
        // As short as the pause between two fights of a run.
        minIntervalMs: 2_000,
        name: "Time to check Leagues.",
        action: "league",
        isReady: () => leagueEnabled.read() && isFeatureUnlocked("league")
            && (checkTimer("nextLeaguesTime") || isFightDue(readFightConditions())),
        execute: fightOrWait,
    },
    isBoosterStatusNeeded: () => boostedOnlyEnabled.read(),
    leaveBattlePage: returnToLeague,
    renderStatusRows: renderStatusRow,
    onPage: showOpponentTools,
});
