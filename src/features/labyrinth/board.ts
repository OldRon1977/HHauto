// board.ts -- shows the choice on the labyrinth page: the arrow on the next hex
// and the path across the floor.

import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { POWER_CALC_IMAGES } from "../../core/images";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    findChosenArrow,
    findHexButton,
    findHexImage,
    findRelicMarks,
    isLabyrinthCleared,
    isRelicChoiceOpen,
    LabyBoardHex,
    readBoard,
    readFloorNumber,
} from "../../game/labyrinthPage";
import { readGirlSquad } from "../../game/pageData";
import { getPage } from "../../game/PageHelper";
import { chooseEasiestPath, chooseNextHex } from "./decide";
import { LABY_PATH_VALUES, planLabyrinthPath } from "./plannedPath";
import { markRelic } from "./relics";
import { pathStrategy } from "./state";

export function showChoice(): void {
    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDLabyrinth")) return;
    if (isRelicChoiceOpen() && findRelicMarks().length === 0) markRelic();

    if (findChosenArrow().length > 0 || isLabyrinthCleared()) return;
    logHHAuto("On Labyrinth page.");

    GM_addStyle('.labChosen {width: 25px; top: 55px; position: relative; left: 35px;}');
    GM_addStyle('.pathChosen {border: 1px solid green; border-radius: 40px;}');

    const board = readBoard();
    if (followPlannedPath(board)) return;
    markNextHex(board);
    drawPath(chooseEasiestPath(board));
}

/**
 * With a path strategy chosen in the menu: mark the first step of the planned
 * path and draw the path (#1581, the reasoning is in plannedPath.ts). False
 * when the strategy is off or no plan comes out of the board; the step-by-step
 * choice runs then, as without a strategy.
 */
function followPlannedPath(board: LabyBoardHex[][]): boolean {
    const strategy = pathStrategy.read();
    if (strategy === 'off') return false;
    const path = planLabyrinthPath(board, LABY_PATH_VALUES[strategy]);
    if (path.length === 0) {
        logHHAuto(`Labyrinth: no ${strategy} path on this board, choosing step by step.`);
        return false;
    }
    const step = path[0];
    if (findHexButton(step).length === 0) {
        logHHAuto(`Labyrinth: planned hex ${step.row}/${step.id} not clickable, choosing step by step.`);
        return false;
    }
    logHHAuto(`Labyrinth ${strategy} path: ` + path.map((h) => `${h.row}/${h.id} ${h.type}`).join(', '));
    putArrow(step);
    drawPath(path);
    return true;
}

/** The arrow goes into the first row, from the start, that still has open hexes. */
function markNextHex(board: LabyBoardHex[][]): void {
    for (const row of board) {
        const options = row.filter((hex) => !hex.done && hex.type !== 'hero');
        if (options.length === 0) continue;

        const hasWoundedGirl = (readGirlSquad() || []).some((girl) => girl.remaining_ego_percent < 100);
        if (debugEnabled.read()) {
            logHHAuto("Options " + JSON.stringify(options));
            logHHAuto("haveGirlWounded " + hasWoundedGirl);
        }
        const chosen = chooseNextHex({ options, hasWoundedGirl, floor: readFloorNumber() });
        if (!chosen) {
            logHHAuto("Row " + options[0].row + ": no hex can be entered.");
            return;
        }
        logHHAuto("Row " + chosen.row + ". chosen " + JSON.stringify(chosen));
        putArrow(chosen);
        return;
    }
}

function putArrow(hex: LabyBoardHex): void {
    findHexButton(hex)[0].insertAdjacentHTML("beforeend", `<img class="labChosen" src=${POWER_CALC_IMAGES.chosen}>`);
}

function drawPath(path: LabyBoardHex[]): void {
    path.filter((hex) => hex.type !== 'hero').forEach((hex) => findHexImage(hex).addClass('pathChosen'));
}
