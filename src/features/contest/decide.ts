// decide.ts -- how long the three contest timers run.

export interface ContestTimes {
    nextContestSeconds: number;
    remainingSeconds: number;
    durationSeconds: number;
    hasClaimableReward: boolean;
}

/** Seconds per timer. */
interface ContestTimers {
    contestRemainingTime: number;
    nextContestTime: number;
    nextContestCollectTime: number;
}

/** For a page without contest data: look again in about an hour. */
const UNKNOWN_TIMES: ContestTimers = {
    contestRemainingTime: 3600,
    nextContestTime: 4000,
    nextContestCollectTime: 4000,
};

export function calculateContestTimers(times: ContestTimes | undefined, safeSeconds: number): ContestTimers {
    if (!times) return UNKNOWN_TIMES;
    const nextContestTime = times.nextContestSeconds + safeSeconds;
    return {
        // A remaining time that is not below the duration belongs to a contest
        // that does not run yet.
        contestRemainingTime: times.remainingSeconds < times.durationSeconds ? times.remainingSeconds : -1,
        nextContestTime,
        nextContestCollectTime: times.hasClaimableReward ? 0 : nextContestTime,
    };
}
