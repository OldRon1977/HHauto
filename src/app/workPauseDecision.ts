// workPauseDecision.ts -- Whether the player's work -- on a team or on the
// hero's gear -- holds the pipeline: the decision, without storage, DOM or
// clock.
//
// workPause.ts gathers the input every tick and acts on the answer. Why the
// pause exists and why it is shaped this way is told there.

import type { WorkZone } from "../core/feature/WorkPauseControl";

/** How long the pause outlives the last sign of work. */
export const WORK_PAUSE_IDLE_MS = 15 * 60_000;

/** What the pause keeps in sessionStorage (Temp_workPause). */
export interface WorkPauseState {
    /** When the player started -- for the log only. */
    since: number;
    /** The last sign of work: a click, a calculation, a step of a run. */
    lastActivity: number;
    zone: WorkZone;
    /** The page of the zone the work started on; a finished run goes back there. */
    zoneUrl?: string;
    /** A run finished and is on its way back to the zone. */
    returnToZone?: boolean;
}

export interface WorkPauseInput {
    state: WorkPauseState;
    now: number;
    /** A page of the zone: edit-team or the team list, or the market. */
    onZonePage: boolean;
    /** Stuff Team, Level-up gear or Upgrade Gear has work stored. */
    runActive: boolean;
    idleMs: number;
}

export type WorkPauseDecision =
    | { kind: 'hold'; remainingMs: number; goToZone: boolean; arrived: boolean }
    | { kind: 'end'; reason: 'idle' | 'left' };

/**
 * Hold or end.
 *
 * The idle limit comes first and applies to runs too: a run that stops
 * making progress -- a queue left behind by a closed tab, a step that
 * never comes -- must not keep the script parked for good. Every step of
 * a run counts as work, so a run that moves never reaches the limit.
 *
 * Off the zone's pages, with no run going and none on its way back, the
 * player has left by their own hand: the pause ends.
 */
export function decideWorkPause(input: WorkPauseInput): WorkPauseDecision {
    const { state, now, onZonePage, runActive, idleMs } = input;
    const idle = Math.max(0, now - state.lastActivity);
    if (idle >= idleMs) return { kind: 'end', reason: 'idle' };
    const remainingMs = idleMs - idle;
    if (runActive) return { kind: 'hold', remainingMs, goToZone: false, arrived: false };
    if (state.returnToZone) {
        return { kind: 'hold', remainingMs, goToZone: !onZonePage, arrived: onZonePage };
    }
    if (onZonePage) return { kind: 'hold', remainingMs, goToZone: false, arrived: false };
    return { kind: 'end', reason: 'left' };
}
