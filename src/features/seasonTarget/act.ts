// act.ts -- what changes the season target: start, end, suspend for a rest,
// dismiss the result.

import type { GetText } from "../../core/feature/GetText";
import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { kickAutoLoop } from "../../core/scheduler/autoLoopKick";
import { autoLoopEnabled, masterEnabled } from "../../core/scheduler/autoLoopSwitch";
import { findById } from "../../game/elementById";
import { describeProgress } from "./decide";
import type { EndReason, SeasonTargetMode, SeasonTargetState } from "./decide";
import { readRunningTarget, storedTarget } from "./state";

/** The notice of a running target and of a result. */
export const NOTICE_ID = 'hhSeasonTarget';

const END_LOG: Record<EndReason, string> = {
    reached: 'target reached',
    noKisses: 'no kiss left',
    spendOff: 'no kiss left, and Spend Kobans is off',
    reserve: 'no kiss left, and buying one would cut into the koban reserve',
    noOpponent: 'the arena offers no opponent to choose',
    unreadable: 'the arena page could not be read (no season mojo or no fight button)',
    left: 'the season pages were left',
    foreignFight: 'a fight the target did not start',
    cancelled: 'cancelled by the player',
};

export function startTarget(mode: SeasonTargetMode, target: number, buyKisses: boolean): void {
    storedTarget.write({ mode, target, buyKisses, wins: 0, fights: 0, since: nowMs() });
    logHHAuto(`Season target: started -- ${target} ${mode}${buyKisses ? ', kisses may be bought' : ''}.`);
    if (!masterEnabled.read()) return;
    // A navigation switches the loop flag off; with it off no tick is
    // scheduled, so one has to be started.
    if (!autoLoopEnabled.read()) kickAutoLoop(500);
}

/**
 * End the target. An end the player caused -- leaving, an own fight, Cancel --
 * takes the notice away. Any other end leaves a result in its place: the
 * pipeline takes over on the next tick and navigates, so a popup would be gone
 * within a second, while the result notice follows the player from page to
 * page.
 */
export function endTarget(reason: EndReason, getText: GetText): void {
    const state = readRunningTarget();
    if (state === null) return;
    findById(NOTICE_ID).remove();
    logHHAuto(`Season target: ended -- ${END_LOG[reason]}. ${describeProgress(state, getText)}, ${state.fights} fights.`);
    if (reason === 'left' || reason === 'foreignFight' || reason === 'cancelled') {
        storedTarget.clear();
        return;
    }
    const result: SeasonTargetState = { ...state, ended: { reason, at: nowMs() } };
    delete result.pending;
    storedTarget.write(result);
}

export function dismissResult(): void {
    if (storedTarget.read()?.ended) storedTarget.clear();
    findById(NOTICE_ID).remove();
}

/** Paranoia is about to flip: if it goes to rest, the way home is its own. */
export function suspendForRest(): void {
    const state = readRunningTarget();
    if (state && !state.suspended) storedTarget.write({ ...state, suspended: true });
}
