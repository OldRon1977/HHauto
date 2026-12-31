// decide.ts -- which champion to fight, and when to look again.

import type { LockedStageRewards } from "../../game/championMapPage";

export type ChampionTimerEntry = {
    /** Whether the player names the champion. The others are ignored entirely. */
    inFilter: boolean;
    /**
     * timer === 0      -> ready right now
     * timer >  0       -> resting, with that many seconds left
     * timer <  0       -> no countdown and nobody has started the champion
     */
    timer: number;
    started: boolean;
};

export interface Champion extends ChampionTimerEntry {
    id: number;
    impression: string;
    /**
     * available: the next stage gives a girl the player fights for.
     * gone:      it gives girls, but none of those the event had here.
     */
    eventGirl: "none" | "available" | "gone";
    /** The event of the girl. */
    eventId?: string;
}

export function canFight(champion: Champion, isForceStart: boolean): boolean {
    return (champion.started || champion.eventGirl === "available" || isForceStart)
        && champion.timer <= 0
        && champion.inFilter;
}

export type ChampionTimerDecision = {
    /**
     * -1: no champion is ready or rests for less than half an hour.
     *  0: at least one is ready right now, or is to be started.
     * >0: the LONGEST rest below 1800s, despite the name.
     */
    minTime: number;
    /**
     * -1: nobody rests, or one is ready.
     * >0: the longest rest of all.
     */
    minTimeEnded: number;
};

/**
 * The rests that decide when to look again. The first champion who is ready or
 * to be started ends the scan. The maximum is meant: by then all the short
 * rests are over and one visit serves them all.
 */
export function decideNextChampionTime(
    champions: ChampionTimerEntry[],
    isForceStart: boolean,
): ChampionTimerDecision {
    let minTime = -1;
    let minTimeEnded = -1;

    for (const { inFilter, timer, started } of champions) {
        if (!inFilter) continue;
        if (timer === 0 || (timer < 0 && !started && isForceStart)) return { minTime: 0, minTimeEnded: -1 };
        if (timer < 0) continue;
        minTimeEnded = Math.max(minTimeEnded, timer);
        if (timer < 1800) minTime = Math.max(minTime, timer);
    }
    return { minTime, minTimeEnded };
}

/** The range to draw the seconds until the next look from. */
export function calculateWaitRange({ minTime, minTimeEnded }: ChampionTimerDecision): [min: number, max: number] {
    if (minTime === 0) return [0, 0.5];
    if (minTime > 0) return [minTime, minTime + 180];
    if (minTimeEnded === -1) return [3600, 4000];
    return [minTimeEnded, minTimeEnded + 180];
}

/** Whether the stage gives one of these girls. */
export function isEventGirlAvailableOnLockedStage(stage: LockedStageRewards, targetGirlIds: number[]): boolean {
    return (stage?.stage?.girl_shards ?? []).some((shard) => targetGirlIds.includes(shard.id_girl));
}

/** What the stage says about the event girls who are to be won at the champion. */
export function judgeEventGirl(stage: LockedStageRewards, targetGirlIds: number[]): Champion["eventGirl"] {
    // A stage without girls says nothing about her.
    if (!stage?.stage?.girl_shards?.length) return "none";
    return isEventGirlAvailableOnLockedStage(stage, targetGirlIds) ? "available" : "gone";
}
