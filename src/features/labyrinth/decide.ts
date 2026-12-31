// decide.ts -- the choice of the next hex step by step, the easiest path across
// the floor and the choice of the relic. No DOM.

import type { LabyBoardHex } from "../../game/labyrinthPage";
import { getNextIndices } from "./plannedPath";

const DIFFICULTIES: Record<string, number> = {
    opponent_super_easy: 0,
    opponent_easy: 1,
    opponent_medium: 2,
    opponent_hard: 3,
    opponent_boss: 4,
    treasure: -3,
};

export function getDifficulty(type: string): number {
    return DIFFICULTIES[type] ?? 0;
}

const isOpponent = (hex: LabyBoardHex) => hex.type.startsWith('opponent_');
const isTreasure = (hex: LabyBoardHex) => hex.type === 'treasure';
const isShrine = (hex: LabyBoardHex) => hex.type === 'shrine';

export interface NextHexState {
    /** The open hexes of the next row, left to right. */
    options: LabyBoardHex[];
    /** A girl of the squad has less than full health. */
    hasWoundedGirl: boolean;
    floor: number;
}

/**
 * The hex to enter next, undefined when none can be entered. Only selectable
 * hexes count: a treasure out of reach must not push out the fights beside it.
 * Filter cascade:
 *
 *   1. shrines: drop unless (hasWoundedGirl AND floor >= 3)
 *      else if any shrine present: keep only shrines
 *   2. treasures: if any treasure present, keep only treasures
 *   3. easy bias: floor < 3 AND any difficulty 1 present: keep only those
 *
 * Of the hexes left, the first one is the seed; then a non-opponent beats an
 * opponent, and of two opponents the lower power wins.
 *
 * If no hex survives, the FIRST selectable one is taken.
 */
export function chooseNextHex({ options, hasWoundedGirl, floor }: NextHexState): LabyBoardHex | undefined {
    const selectable = options.filter((hex) => hex.selectable);
    let candidates = selectable;
    const keepIfAny = (wanted: (hex: LabyBoardHex) => boolean) => {
        const matching = candidates.filter(wanted);
        if (matching.length > 0) candidates = matching;
    };

    if (!hasWoundedGirl || floor < 3) candidates = candidates.filter((hex) => !isShrine(hex));
    else keepIfAny(isShrine);
    keepIfAny(isTreasure);
    if (floor < 3) keepIfAny((hex) => getDifficulty(hex.type) === 1);

    let chosen: LabyBoardHex | undefined;
    for (const hex of candidates) {
        if (chosen === undefined
            || (isOpponent(chosen) && (!isOpponent(hex) || chosen.power > hex.power))) {
            chosen = hex;
        }
    }
    return chosen ?? selectable[0];
}

/**
 * Every path across the floor: DFS over a row-of-cells matrix using the
 * adjacency rules in getNextIndices. Empty leading rows are skipped.
 */
export function buildPathsFromMatrix(matrix: LabyBoardHex[][]): LabyBoardHex[][] {
    const rows = matrix.length;
    const paths: LabyBoardHex[][] = [];
    const lastRow = rows - 1;

    const dfs = (row: number, idx: number, acc: LabyBoardHex[]) => {
        acc.push(matrix[row][idx]);

        if (row === lastRow) {
            paths.push(acc.slice());
            acc.pop();
            return;
        }

        const nextLen = matrix[row + 1].length;
        // An unrecognised row pair: no further descent from here.
        for (const ni of getNextIndices(idx, matrix[row].length, nextLen) ?? []) {
            if (ni >= 0 && ni < nextLen) dfs(row + 1, ni, acc);
        }

        acc.pop();
    };

    let startRow = 0;
    while (startRow < rows && matrix[startRow].length === 0) startRow++;
    if (startRow >= rows) return paths;

    for (let i = 0; i < matrix[startRow].length; i++) {
        dfs(startRow, i, []);
    }

    return paths;
}

/** Keep only paths that contain at least one treasure. */
export function filterPathsWithTreasure(paths: LabyBoardHex[][]): LabyBoardHex[][] {
    return paths.filter((path) => path.some(isTreasure));
}

/** Ascending by the sum of the difficulties; sorts the given array in place. */
export function sortPathsByDifficulty(paths: LabyBoardHex[][]): LabyBoardHex[][] {
    const sum = (path: LabyBoardHex[]) => path.reduce((total, hex) => total + getDifficulty(hex.type), 0);
    return paths.sort((a, b) => sum(a) - sum(b));
}

/**
 * The easiest path across the whole floor, walked hexes included; one with a
 * treasure if there is any. Empty when there is no path.
 */
export function chooseEasiestPath(board: LabyBoardHex[][]): LabyBoardHex[] {
    const paths = buildPathsFromMatrix(board);
    const withTreasure = filterPathsWithTreasure(paths);
    return sortPathsByDifficulty(withTreasure.length > 0 ? withTreasure : paths)[0] ?? [];
}

interface RelicTraits {
    rarity: number;
    isGirl: boolean;
    element: string;
}

/** The first of the rarest. */
function findRarest<T extends RelicTraits>(relics: T[]): T | undefined {
    let rarest: T | undefined;
    for (const relic of relics) {
        if (rarest === undefined || relic.rarity > rarest.rarity) rarest = relic;
    }
    return rarest;
}

/**
 * The relic to claim: the rarest without girl and element, else the rarest
 * with an element, else the rarest of all.
 */
export function chooseRelic<T extends RelicTraits>(relics: T[]): T | undefined {
    return findRarest(relics.filter((relic) => !relic.isGirl && relic.element === ''))
        ?? findRarest(relics.filter((relic) => relic.element !== ''))
        ?? findRarest(relics);
}
