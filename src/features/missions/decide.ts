// decide.ts -- which mission to start.

import type { MissionData } from "../../game/missionsPage";

export interface MissionReward {
    classList: DOMTokenList;
    type: string;
    data?: unknown;
}

/** A mission that can be started. */
export interface StartableMission {
    element: HTMLElement;
    data: MissionData;
    rewards: MissionReward[];
}

export interface MissionPreferences {
    isKobansFirst: boolean;
    isLongestFirst: boolean;
}

/**
 * The first mission with kobans when the player wants those first, otherwise
 * the shortest or the longest one; the first of equals.
 */
export function chooseMission<T extends { data: Pick<MissionData, "duration">, rewards: unknown[] }>(
    missions: T[],
    { isKobansFirst, isLongestFirst }: MissionPreferences,
): T {
    let chosen = missions[0];
    for (const mission of missions) {
        if (JSON.stringify(mission.rewards).includes("koban") && isKobansFirst) return mission;
        const difference = Number(mission.data.duration) - Number(chosen.data.duration);
        if (isLongestFirst ? difference > 0 : difference < 0) chosen = mission;
    }
    return chosen;
}
