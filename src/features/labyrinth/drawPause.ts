// drawPause.ts -- counts the fights that change nothing and pauses the
// labyrinth after LABY_DRAW_LIMIT of them in a row. The reasoning is in draws.ts.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { getSecondsLeft, setTimer } from "../../core/timers/timers";
import { readChosenOpponent } from "../../game/labyrinthPage";
import { readGirlSquad } from "../../game/pageData";
import {
    countDraws, EMPTY_LABY_DRAW_STATE, LABY_DRAW_LIMIT, LABY_DRAW_PAUSE_SECONDS, LabyDrawState, LabyFightSnapshot,
} from "./draws";
import { drawState } from "./state";

const readDrawState = (): LabyDrawState => drawState.read() ?? EMPTY_LABY_DRAW_STATE;

function readNextFight(): LabyFightSnapshot | null {
    const opponent = readChosenOpponent();
    if (opponent === null) return null;
    const squadEgo = (readGirlSquad() || []).reduce((sum, girl) => sum + (Number(girl.remaining_ego_percent) || 0), 0);
    return { ...opponent, squadEgo };
}

/**
 * Counts the draws against the opponent about to be fought. True means the
 * labyrinth pauses now: the block gives its slot up instead of fighting.
 */
export function pauseAfterRepeatedDraws(): boolean {
    const state = readDrawState();
    const next = readNextFight();
    if (next === null) {
        if (state.last !== null || state.draws > 0) {
            drawState.write({ ...EMPTY_LABY_DRAW_STATE, pausedUntil: state.pausedUntil });
        }
        return false;
    }
    const draws = countDraws(state, next);
    if (draws >= LABY_DRAW_LIMIT) {
        logHHAuto(`Labyrinth: ${draws} fights in a row against ${next.target} changed nothing (draw), pausing ${LABY_DRAW_PAUSE_SECONDS / 60} minutes.`);
        setTimer('nextLabyrinthTime', LABY_DRAW_PAUSE_SECONDS);
        drawState.write({ ...EMPTY_LABY_DRAW_STATE, pausedUntil: nowMs() + LABY_DRAW_PAUSE_SECONDS * 1000 });
        return true;
    }
    if (draws > 0) logHHAuto(`Labyrinth: draw ${draws}/${LABY_DRAW_LIMIT} against ${next.target}.`);
    drawState.write({ last: next, fought: false, draws, pausedUntil: state.pausedUntil });
    return false;
}

/** The script is about to press the fight button: the next choice is compared with this fight. */
export function noteFightLaunched(): void {
    const state = readDrawState();
    if (state.last !== null) drawState.write({ ...state, fought: true });
}

/** Whether the labyrinth timer runs out a pause that draws caused. */
export function isPausedForDraws(): boolean {
    return readDrawState().pausedUntil > nowMs() && getSecondsLeft('nextLabyrinthTime') > 0;
}
