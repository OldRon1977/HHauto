// feature.ts -- manifest of the contests.
//
// Claims the rewards of ended contests, and keeps the timers from which
// mechanics/contestWait.ts tells whether the script waits for the next contest.
//
// The timers are read on the contests page only. When "wait for contest" is on
// and the next contest has begun, onTick goes there; onPage sets them when the
// player opens the page before that.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer, getTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findContestClaimButtons } from "../../game/contestPage";
import { readHasContestsData } from "../../game/pageData";
import { contestWaitEnabled } from "../../mechanics/contestWait";
import { claimContestRewards, updateContestTimersOnce } from "./act";
import { contestCollectEnabled } from "./state";
import { addStyles, renderWaitRows } from "./ui";

const isCollecting = () => ConfigHelper.getHHScriptVars("isEnabledContest", false) && contestCollectEnabled.read();

export const contest = defineFeature({
    id: "contest",
    summary: "Claims the rewards of ended contests and keeps the times of the running and the next one.",
    block: {
        id: "handleContest",
        minIntervalMs: 5_000,
        name: "Time to get contest rewards.",
        action: "contest",
        isReady: () => isCollecting()
            && (checkTimer("nextContestCollectTime") || !!readHasContestsData() || findContestClaimButtons().length > 0),
        execute: claimContestRewards,
    },
    isTickDue: () => contestWaitEnabled.read() && checkTimer("nextContestTime"),
    onTick: updateContestTimersOnce,
    onPage: () => {
        if (getTimer("nextContestTime") === -1) updateContestTimersOnce();
    },
    timerRow: { labelId: "pinfoContestCollect", timer: "nextContestCollectTime", isShown: isCollecting },
    renderStatusRows: renderWaitRows,
    addStyles,
});
