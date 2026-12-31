// act.ts -- claims the rewards of ended contests and sets the contest timers.

import { logHHAuto } from "../../core/log/log";
import { setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findContestClaimButtons } from "../../game/contestPage";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { getContestSafeTime } from "../../mechanics/contestWait";
import { calculateContestTimers } from "./decide";
import { readContestTimes } from "./read";

/** True when the page is changing; the caller comes back on the next tick. */
function goToContestsPage(): boolean {
    const contestsPage = ConfigHelper.getHHScriptVars("pagesIDContests");
    if (getPage() === contestsPage) return false;
    logHHAuto("Navigating to contests page.");
    gotoPage(contestsPage);
    return true;
}

/** Returns whether the script is busy: the page is changing. */
function updateContestTimers(): boolean {
    if (goToContestsPage()) return true;

    const times = readContestTimes();
    if (!times) logHHAuto("ERROR getting next contest timers, ignore...");
    for (const [name, seconds] of Object.entries(calculateContestTimers(times, getContestSafeTime()))) {
        setTimer(name, seconds);
    }
    return false;
}

let isUpdateUsedUp = false;

/**
 * The update that runs without a reward to claim: once per page load. From
 * then on claimContestRewards only updates the timers after a claim.
 *
 * Undefined when it does nothing for that reason, which is not the same as
 * false: the loop goes to paranoia rest only on a tick that is false, and a
 * block that returns undefined counts as busy.
 */
export function updateContestTimersOnce(): boolean | undefined {
    if (isUpdateUsedUp) return undefined;
    isUpdateUsedUp = true;
    return updateContestTimers();
}

/** Claims one reward per call. Undefined as in updateContestTimersOnce. */
export function claimContestRewards(): boolean | undefined {
    if (goToContestsPage()) return true;

    logHHAuto("On contests page.");
    logHHAuto("Collecting finished contests's reward.");
    const claimButtons = findContestClaimButtons();
    logHHAuto(`Found ${claimButtons.length} contest to be collected`);
    if (claimButtons.length > 0) {
        const claimButton = claimButtons.first();
        const contest = claimButton.parents(".contest");
        logHHAuto(`Collected contest id : ${contest.attr("id_contest")}.`);
        claimButton.trigger("click");
        // Without this the claimed contest would still count as claimable, for
        // the timers below and on the next tick.
        contest.remove();
        // One claim per tick and no reload in between: a reload after each
        // would be several in quick succession, each one a chance for the
        // Forbidden race the POST mutex exists for (ADR-003).
        if (claimButtons.length > 1) return true;
        // An update before the claim has left nextContestCollectTime at 0.
        return updateContestTimers();
    }
    return isUpdateUsedUp ? undefined : updateContestTimers();
}
