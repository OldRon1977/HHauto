// decide.ts -- what the Boss Bang asks for next, and with which team to fight.

/** What the event tab asks for next. */
export type BossBangStep = 'blocked' | 'claim' | 'build' | 'fight' | 'done';

/** What the open event tab shows. */
export interface EventTab {
    isBelowRequirements: boolean;
    hasChest: boolean;
    isPotionGoalReached: boolean;
    hasEmptySlot: boolean;
    hasBangButton: boolean;
    /** Slot indexes of the teams that can fight. */
    readyTeams: number[];
}

const TEAM_COUNT = 5;

/**
 * The order the teams fight in, as slot indexes (0 = team 1). The
 * setting names the team to start with: 1 goes up (1, 2, 3, 4, 5), any
 * other number goes down from there and then on from the last team
 * (5: 5, 4, 3, 2, 1 -- 3: 3, 2, 1, 5, 4).
 */
export function calculateTeamOrder(firstTeam: number, count = TEAM_COUNT): number[] {
    const first = Math.min(Math.max(Math.trunc(firstTeam) || count, 1), count);
    const order: number[] = [];
    if (first === 1) {
        for (let team = 1; team <= count; team++) order.push(team - 1);
    } else {
        for (let team = first; team >= 1; team--) order.push(team - 1);
        for (let team = count; team > first; team--) order.push(team - 1);
    }
    return order;
}

/** Slot index of the next team to fight with, or -1 when none can fight. */
export function chooseTeam(firstTeam: number, readyTeams: number[]): number {
    return calculateTeamOrder(firstTeam).find(index => readyTeams.includes(index)) ?? -1;
}

export function chooseStep(tab: EventTab, firstTeam: number): BossBangStep {
    if (tab.isBelowRequirements) return 'blocked';
    if (tab.hasChest) return 'claim';
    if (tab.isPotionGoalReached) return 'done';
    if (tab.hasEmptySlot) return 'build';
    if (chooseTeam(firstTeam, tab.readyTeams) >= 0 && tab.hasBangButton) return 'fight';
    return 'done';
}
