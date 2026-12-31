// workPause.ts -- Keep the pipeline out while the player works on a team or
// on the hero's gear.
//
// Working on a team is a sequence, not one click: calculate, Apply (the page
// reloads), Team gear (it reloads again), Level-up gear, Level-up team or
// Stuff Team (they leave for the upgrade, harem, girl and quest pages and
// come back). Measured on a
// live account (#1888): the in-memory hold of autoLoopHold.ts covered the
// calculation itself, but one second after it ended a due League block left
// edit-team, and Apply pressed a second later saved the team while the page
// was already going -- the team fought without gear and skills. After every
// reload the first tick runs the pipeline before HHauto's own button is even
// on the page again, so nothing that lives in memory or in the popup can
// cover this.
//
// The pause therefore lives in sessionStorage (Temp_workPause) and is asked
// every tick before the pipeline, the first tick after a reload included.
//
// It has a zone: the team pages (edit-team and the team list), started by the
// team popup, or the market, started by the HH Gear menu -- the gear work on
// the market is the same kind of sequence: preview, Equip (the page reloads),
// Upgrade Gear over the upgrade pages and back. The pause holds
//   - on the pages of its zone,
//   - on every page of a running Level-up team (the grade quests included),
//     Stuff Team, Level-up gear or Upgrade Gear,
//   - on the way back to the zone after such a run finished.
// It ends when the player leaves the zone by their own hand, presses
// "Resume automation" on the notice every held page shows, after
// WORK_PAUSE_IDLE_MS without any sign of work, or when a run gives up -- the
// run then sends the player home.
//
// The decision is workPauseDecision.ts, the notice ui/workPauseNotice.ts; this
// file stores the pause, gathers the input and acts. autoLoop.ts asks it every
// tick; the features get workPauseControl from their callers.

import { nowMs } from "../core/clock";
import type { WorkPauseControl, WorkZone } from "../core/feature/WorkPauseControl";
import { logHHAuto } from "../core/log/log";
import { autoLoopHolder } from "../core/scheduler/autoLoopHold";
import { kickAutoLoop } from "../core/scheduler/autoLoopKick";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { onPlayerActivity } from "../core/scheduler/playerActivity";
import { defineState } from "../core/state/defineState";
import { isRecord, jsonType } from "../core/state/stateTypes";
import type { StateType } from "../core/state/stateTypes";
import { girlUpgradeQueue, heroUpgradeQueue } from "../features/gear/state";
import { ConfigHelper } from "../game/ConfigHelper";
import { findOpenUpgradePage } from "../game/gearUpgradePage";
import { getPage } from "../game/PageHelper";
import { gotoPage, readPageAddress } from "../game/PageNavigationService";
import { toolMode } from "../mechanics/haremToolRun";
import { removeWorkPauseNotice, showWorkPauseNotice } from "../ui/workPauseNotice";
import { decideWorkPause, WORK_PAUSE_IDLE_MS } from "./workPauseDecision";
import type { WorkPauseState } from "./workPauseDecision";

/** mousemove fires constantly; one storage write per this many ms is plenty
 *  against a limit counted in minutes. */
const TOUCH_THROTTLE_MS = 2000;
/** The tick runs every second; the log hears from the pause once a minute. */
const HOLD_LOG_EVERY_MS = 60_000;
const GO_TO_ZONE_RETRY_MS = 10_000;
/** Below this, a sign of work is not worth a log line. */
const QUIET_LOG_MS = 60_000;
/** The loop starts again this long after "Resume automation". */
const RESUME_DELAY_MS = 500;

/** A pause 8.17.0 left in a tab knew only the team zone, under other names. */
type OldWorkPauseState = Pick<WorkPauseState, "since" | "lastActivity"> & { teamUrl?: string; returnToTeam?: boolean };

const storedPauseType = jsonType((value): value is WorkPauseState | OldWorkPauseState =>
    isRecord(value) && typeof value.lastActivity === "number");

const workPauseType: StateType<WorkPauseState> = {
    ...storedPauseType,
    parse: (text) => {
        const stored = storedPauseType.parse(text);
        if (stored === undefined || ("zone" in stored && stored.zone)) return stored as WorkPauseState | undefined;
        const { since, lastActivity, teamUrl, returnToTeam } = stored as OldWorkPauseState;
        return { since, lastActivity, zone: "team", zoneUrl: teamUrl, returnToZone: returnToTeam };
    },
};

// The session's storage: the pause has to survive the reloads of Apply, Team
// gear and the gear equip, and belongs to the tab the player works in.
const workPause = defineState({ key: "Temp_workPause", kind: "session", type: workPauseType });

let lastTouchAtMs = 0;
let lastHoldLogAtMs = 0;
/** When the way back was last asked for; gotoPage refuses while another
 *  navigation is in flight, so the next tick may have to ask again. */
let lastWayBackAtMs = 0;
let isListening = false;

const isPageOneOf = (page: string, ...pageIds: string[]): boolean =>
    pageIds.some((pageId) => page === ConfigHelper.getHHScriptVars(pageId));

function isZonePage(zone: WorkZone, page: string): boolean {
    return zone === "gear"
        ? isPageOneOf(page, "pagesIDShop")
        : isPageOneOf(page, "pagesIDEditTeam", "pagesIDBattleTeams");
}

/**
 * A run has work stored AND the page is one of its own. Both, because the
 * stored work outlives the run when the player walks away from it; on a
 * page of their choosing the pause must not hold for a run that is not
 * running.
 */
function isRunActive(page: string): boolean {
    if (toolMode.read() === "team"
        && isPageOneOf(page, "pagesIDWaifu", "pagesIDHarem", "pagesIDGirlPage", "pagesIDQuest")) {
        return true;
    }
    const isUpgradePage = findOpenUpgradePage() !== null;
    if (girlUpgradeQueue.read().length > 0 && (isUpgradePage || isPageOneOf(page, "pagesIDGirlPage"))) return true;
    return heroUpgradeQueue.read().length > 0 && (isUpgradePage || isPageOneOf(page, "pagesIDShop"));
}

/** Begin the pause for a zone, or keep the one already running there and
 *  count this as work. Work in the other zone replaces it. */
function startWorkPause(zone: WorkZone): void {
    const now = nowMs();
    const stored = workPause.read();
    const running = stored?.zone === zone ? stored : undefined;
    workPause.write({
        since: running ? running.since : now,
        lastActivity: now,
        zone,
        zoneUrl: isZonePage(zone, getPage()) ? readPageAddress() : running?.zoneUrl,
        returnToZone: false,
    });
    lastTouchAtMs = now;
    if (!running) logHHAuto(`Work pause: started (${zone}) -- the automation waits while the player works.`);
}

/**
 * A sign of work: the idle limit counts from here. No-op without a pause.
 *
 * `source` says what it was. After a quiet minute or more the log names it:
 * a player reported the minutes falling and then jumping back to 15 with
 * nobody at the page, and Chromium, measured, sends nothing of the kind --
 * the line is what tells the cause in the browser where it happens.
 */
function touchWorkPause(source: string): void {
    const now = nowMs();
    if (now - lastTouchAtMs < TOUCH_THROTTLE_MS) return;
    const state = workPause.read();
    if (!state) return;
    lastTouchAtMs = now;
    const quietMs = now - state.lastActivity;
    if (quietMs >= QUIET_LOG_MS) {
        logHHAuto(`Work pause: activity after ${Math.round(quietMs / 1000)} s quiet -- ${source}; back to ${WORK_PAUSE_IDLE_MS / 60_000} min.`);
    }
    workPause.write({ ...state, lastActivity: now });
}

/** A run finished: hold on until the player is back in the zone. */
function returnToZone(): void {
    const state = workPause.read();
    if (state) workPause.write({ ...state, lastActivity: nowMs(), returnToZone: true });
}

/** End the pause and take the notice away. */
function endWorkPause(reason: string): void {
    if (!workPause.read()) return;
    workPause.clear();
    removeWorkPauseNotice();
    logHHAuto(`Work pause: ended -- ${reason}.`);
}

/** The pause for a feature, which must not import this file. */
export const workPauseControl: WorkPauseControl = {
    start: startWorkPause,
    touch: touchWorkPause,
    isActive: () => workPause.read() !== undefined,
    returnToZone,
    end: endWorkPause,
};

/**
 * Asked by every tick, before the pipeline. True while the pipeline has to
 * wait. Also keeps the notice up to date, sends a finished run back to its
 * zone, and ends the pause when the decision says so.
 */
export function workPauseHolds(page: string): boolean {
    // A calculation holds the loop in memory; its minutes are work too.
    const holder = autoLoopHolder();
    if (holder !== null) touchWorkPause(holder);
    const state = workPause.read();
    if (!state) {
        removeWorkPauseNotice();
        return false;
    }
    const now = nowMs();
    const onZonePage = isZonePage(state.zone, page);
    const runActive = isRunActive(page);
    const decision = decideWorkPause({ state, now, onZonePage, runActive, idleMs: WORK_PAUSE_IDLE_MS });
    if (decision.kind === 'end') {
        endWorkPause(decision.reason === 'idle'
            ? `${WORK_PAUSE_IDLE_MS / 60_000} minutes without work (${state.zone})`
            : `the ${state.zone} page was left and no run is going`);
        return false;
    }
    if (runActive) touchWorkPause('a step of a run');
    if (decision.arrived) workPause.write({ ...state, lastActivity: now, returnToZone: false });
    if (decision.goToZone && now - lastWayBackAtMs >= GO_TO_ZONE_RETRY_MS) {
        lastWayBackAtMs = now;
        logHHAuto(`Work pause: the run is done, back to the ${state.zone} page.`);
        goToZonePage(state.zone, state.zoneUrl);
    }
    if (onZonePage && !isListening) {
        isListening = true;
        onPlayerActivity(touchWorkPause);
    }
    if (now - lastHoldLogAtMs >= HOLD_LOG_EVERY_MS) {
        lastHoldLogAtMs = now;
        logHHAuto(`Work pause: holding the automation, ${Math.ceil(decision.remainingMs / 60_000)} min left without work.`);
    }
    showWorkPauseNotice(state.zone, decision.remainingMs, resumeAutomation);
    return true;
}

function resumeAutomation(): void {
    endWorkPause('resumed by the player');
    // A run switches the loop flag off for its own pages; then no
    // tick is scheduled and one has to be started. With the flag on
    // a tick is coming anyway, and a kick would start a second chain.
    if (!autoLoopEnabled.read()) kickAutoLoop(RESUME_DELAY_MS);
}

/**
 * Back to the page of the zone the work started on. gotoPage takes a page
 * id, not a path -- measured: '/edit-team.html?battle_type=leagues' came back
 * as "Unknown goto page request" and the run stayed on the last girl page --
 * so the query of the stored URL goes in as arguments, which keeps the team
 * slot the player had open.
 */
function goToZonePage(zone: WorkZone, zoneUrl: string | undefined): void {
    const args: Record<string, string> = {};
    // `sess` is Nutaku's session parameter; gotoPage adds its own.
    new URLSearchParams(zoneUrl?.split('?')[1] ?? '').forEach((value, key) => { if (key !== 'sess') args[key] = value; });
    gotoPage(ConfigHelper.getHHScriptVars(zone === 'gear' ? 'pagesIDShop' : 'pagesIDEditTeam'), args);
}
