// decide.ts -- when the run of several pulls stops.

/** The one pachinko that never offers girls; its prizes are pieces of equipment. */
const PANEL_WITHOUT_GIRLS = "equipment";

export interface PrizeState {
    panelType: string;
    girlsToWin: number;
    /** Whether the page shows the prizes at all. Without them a count of 0 is no answer. */
    arePrizesShown: boolean;
}

export function isWithoutGirls({ panelType, girlsToWin, arePrizesShown }: PrizeState): boolean {
    return arePrizesShown && panelType !== PANEL_WITHOUT_GIRLS && girlsToWin <= 0;
}

/**
 * The orbs left. The count in the answer of the game is preferred over the one
 * on the page, which lags during a fast run: going by it spends more orbs than
 * the player wanted (#1745). The page counts before the first answer, and when
 * the answer does not name the kind.
 */
export function chooseOrbsLeft(answeredCount: number | undefined, shownCount: number): number {
    return answeredCount !== undefined && answeredCount >= 0 ? answeredCount : shownCount;
}
