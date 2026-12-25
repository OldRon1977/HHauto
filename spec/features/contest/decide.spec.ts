import { calculateContestTimers } from "../../../src/features/contest/decide";

// A contest of one day with one hour left; the next one begins right after it.
const RUNNING = { nextContestSeconds: 3600, remainingSeconds: 3600, durationSeconds: 86400, hasClaimableReward: false };

describe("calculateContestTimers", () => {
    it("adds the safety time to the next contest, not to the end of the running one", () => {
        expect(calculateContestTimers(RUNNING, 120)).toEqual({
            contestRemainingTime: 3600,
            nextContestTime: 3720,
            nextContestCollectTime: 3720,
        });
    });

    it("makes the collecting due at once while a reward is left", () => {
        expect(calculateContestTimers({ ...RUNNING, hasClaimableReward: true }, 120)).toEqual({
            contestRemainingTime: 3600,
            nextContestTime: 3720,
            nextContestCollectTime: 0,
        });
    });

    it.each([
        [86399, 86399],
        [86400, -1],
        [90000, -1],
    ])("with %d of 86400 seconds left the contest ends in %d", (remainingSeconds, expected) => {
        expect(calculateContestTimers({ ...RUNNING, remainingSeconds }, 0).contestRemainingTime).toBe(expected);
    });

    it("looks again in about an hour when the times are unknown", () => {
        expect(calculateContestTimers(undefined, 120)).toEqual({
            contestRemainingTime: 3600,
            nextContestTime: 4000,
            nextContestCollectTime: 4000,
        });
    });
});
