import { isTimeToFight } from "../../../src/features/pantheon/decide";
import type { FightConditions } from "../../../src/features/pantheon/decide";

const conditions = (changes: Partial<FightConditions>): FightConditions => ({
    worship: 0,
    threshold: 0,
    runThreshold: 0,
    isRunOngoing: false,
    isTimerExpired: true,
    plannedSpending: 0,
    isBoosterMissing: false,
    hasDailyGoal: false,
    ...changes,
});

describe("isTimeToFight", () => {
    it.each<[string, Partial<FightConditions>, boolean]>([
        ["no worship", {}, false],
        ["worship above the threshold", { worship: 1 }, true],
        ["worship at the threshold, which is kept", { worship: 5, threshold: 5 }, false],
        ["the timer still runs", { worship: 100, isTimerExpired: false }, false],
        ["below the run threshold", { worship: 49, runThreshold: 50 }, false],
        ["at the run threshold", { worship: 50, runThreshold: 50 }, true],
        ["at the run threshold, but not above the threshold", { worship: 5, threshold: 5, runThreshold: 5 }, false],
        ["below the run threshold in a run", { worship: 1, runThreshold: 50, isRunOngoing: true }, true],
        ["at the threshold in a run", { worship: 5, threshold: 5, runThreshold: 50, isRunOngoing: true }, false],
        ["the booster is missing", { worship: 10, isBoosterMissing: true }, false],
        ["the booster is missing, for a daily goal", { worship: 10, isBoosterMissing: true, hasDailyGoal: true }, true],
        ["a daily goal without worship", { hasDailyGoal: true }, false],
        ["planned spending, whatever else says no",
            { worship: 1, threshold: 100, runThreshold: 100, isTimerExpired: false, isBoosterMissing: true, plannedSpending: 1 }, true],
        ["planned spending without worship", { plannedSpending: 5 }, false],
    ])("%s", (_name, changes, expected) => {
        expect(isTimeToFight(conditions(changes))).toBe(expected);
    });
});
