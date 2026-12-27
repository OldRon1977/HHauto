// autoLoop.ts -- the main loop. Each tick schedules the next one after the
// stored interval, as long as Temp_autoLoop is on.
//
// One tick:
//   1. refreshes the info panel and the menu button
//   2. lets the script act, while it may (burst.ts) and nothing holds it: no
//      mouse pause, no hold (autoLoopHold.ts), no work pause (workPause.ts).
//      The tick then goes to a running season target, otherwise to the block
//      scheduler, which runs at most one block's step.
//   3. runs the page handlers (pageHandlers.ts), acting or not
//   4. changes between burst and rest when that is due (paranoia.ts)
//   5. forgets the last action after an idle tick
//
// The panel, the menu button and the defaults come from connectAutoLoop: their
// files are in no layer yet, and app/ does not import those.
//
// Used by: index.ts (wires it as the kick), StartService (first tick, connects it)
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import type { AutoLoopContext } from "../core/scheduler/AutoLoopContext";
import { autoLoopHolder } from "../core/scheduler/autoLoopHold";
import { autoLoopEnabled, masterEnabled, readStoredIntervalMs } from "../core/scheduler/autoLoopSwitch";
import { lastAction } from "../core/scheduler/lastAction";
import { isUserPauseActive } from "../core/scheduler/mousePause";
import { paranoiaEnabled } from "../core/scheduler/paranoiaSwitch";
import { checkTimer } from "../core/timers/timers";
import { contest } from "../features/contest/feature";
import { seasonTarget } from "../features/seasonTarget/feature";
import { isPostInFlight } from "../game/ajaxTracker";
import { readEnergy } from "../game/HeroHelper";
import { closeMessagePopup } from "../game/messagePopup";
import { getPage } from "../game/PageHelper";
import { canCollectCompetitionActive } from "../mechanics/contestWait";
import { trackEnergies } from "../mechanics/energyChanges";
import { scanForDueEvents } from "../mechanics/eventScan";
import { getTextForUI } from "../ui/i18n/getTextForUI";
import { isBurstActive } from "./burst";
import { handlePageSpecific } from "./pageHandlers";
import { flipParanoia, forgetRestPlan } from "./paranoia";
import { getBlockScheduler } from "./schedulerSetup";
import { workPauseHolds } from "./workPause";

export interface AutoLoopPorts {
    refreshPanel: () => void;
    showActivity: (isActive: boolean) => void;
    /** Sets every stored value to its default, the settings of the player too. */
    resetToDefaults: () => void;
}

let ports: AutoLoopPorts | undefined;

export function connectAutoLoop(newPorts: AutoLoopPorts): void {
    ports = newPorts;
}

/** The loop asks every tick, so the log says only this often why it is held. */
const HOLD_LOG_PAUSE_MS = 2000;
let lastHoldLogAtMs = 0;

function logHold(isUserPaused: boolean, holder: string | null): void {
    if (!isUserPaused && !holder) return;
    if (nowMs() - lastHoldLogAtMs < HOLD_LOG_PAUSE_MS) return;
    lastHoldLogAtMs = nowMs();
    logHHAuto(isUserPaused ? "Mouse pause active, holding automation." : `Automation held by ${holder}.`);
}

async function act(context: AutoLoopContext): Promise<void> {
    if (!checkTimer("paranoiaSwitch")) forgetRestPlan();
    trackEnergies();

    if (seasonTarget.takeover.isActive()) {
        // A season target has the tick to itself: no block, no contest timer,
        // nothing else navigates until it ends.
        if (!isPostInFlight()) await seasonTarget.takeover.tick(context, (labelId) => getTextForUI(labelId, "elementText"));
        return;
    }

    // undefined is kept as it is: the checks for "busy === false" at the end
    // of the tick tell it apart from false.
    if (contest.isTickDue()) context.busy = contest.onTick();
    context.canCollectCompetitionActive = canCollectCompetitionActive();
    Object.assign(context, scanForDueEvents());

    // The blocks are what sends state-changing requests, so they wait while one
    // is in flight or another caller holds the mutex (#1598,
    // docs/decisions/ADR-003-ajax-post-mutex.md). Only they: holding the whole
    // tick starved the menu.
    if (isPostInFlight()) {
        logHHAuto("AutoLoop: POST in flight, deferring action handlers this tick");
        return;
    }
    // When the contests have started something, a navigation of a block would
    // be swallowed, and its cool-down would count from a run that did nothing.
    if (!context.busy) await getBlockScheduler().tick(context);
}

export async function autoLoop(): Promise<void> {
    if (!ports) throw new Error("autoLoop ran before connectAutoLoop");
    ports.refreshPanel();
    const isBurst = isBurstActive();
    ports.showActivity(isBurst);
    closeMessagePopup(isBurst);

    const context: AutoLoopContext = {
        busy: false,
        lastActionPerformed: lastAction.read(),
        currentPower: readEnergy("fight"),
        canCollectCompetitionActive: false,
        eventIDs: [],
        bossBangEventIDs: [],
        currentPage: getPage(),
    };

    const isUserPaused = isUserPauseActive();
    // Temp_autoLoop only stops the next tick from being scheduled, not this
    // one; a long calculation on the page therefore holds the actions itself.
    const holder = autoLoopHolder();
    if (isBurst) logHold(isUserPaused, holder);
    // Asked on every tick, acting or not, so that its notice stays current and
    // it can end itself.
    const isWorkPaused = workPauseHolds(context.currentPage);
    if (isBurst && !isUserPaused && !holder && !isWorkPaused) await act(context);

    await handlePageSpecific(context);

    // A pause or a hold may have begun during the tick, so both are asked again.
    if (context.busy === false && !isUserPauseActive() && !autoLoopHolder() && !isWorkPaused
        && paranoiaEnabled.read() && masterEnabled.read() && autoLoopEnabled.read() && checkTimer("paranoiaSwitch")) {
        // Going to rest sends the script home; a season target must not read
        // that as the player leaving the season.
        if (isBurst) seasonTarget.takeover.suspendForRest();
        // Asked again: the menu may have been opened since the tick began.
        flipParanoia(isBurstActive());
    }

    if (context.busy === false && isBurst && !isUserPauseActive()) context.lastActionPerformed = "none";
    if (context.lastActionPerformed !== lastAction.read()) {
        logHHAuto("lastActionPerformed changed to " + context.lastActionPerformed);
    }
    lastAction.write(context.lastActionPerformed);

    const intervalMs = readStoredIntervalMs();
    if (Number.isNaN(intervalMs)) {
        logHHAuto("AutoLoopTimeMili is not a number.");
        ports.resetToDefaults();
    } else if (autoLoopEnabled.read()) {
        setTimeout(autoLoop, intervalMs);
    } else {
        logHHAuto("autoLoop Disabled");
    }
}
