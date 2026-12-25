import { isFightDue } from "../../src/mechanics/energyFight";
import type { EnergyFightConditions } from "../../src/mechanics/energyFight";

const conditions = (changes: Partial<EnergyFightConditions>): EnergyFightConditions => ({
    energy: 0,
    threshold: 0,
    runThreshold: 0,
    isRunOngoing: false,
    isTimerExpired: true,
    plannedSpending: 0,
    isBoosterMissing: false,
    ...changes,
});

describe("isFightDue", () => {
    it.each<[string, Partial<EnergyFightConditions>, boolean]>([
        ["no energy", {}, false],
        ["energy above the threshold", { energy: 1 }, true],
        ["energy at the threshold, which is kept", { energy: 5, threshold: 5 }, false],
        ["the timer still runs", { energy: 100, isTimerExpired: false }, false],
        ["below the run threshold", { energy: 49, runThreshold: 50 }, false],
        ["at the run threshold", { energy: 50, runThreshold: 50 }, true],
        ["at the run threshold, but not above the threshold", { energy: 5, threshold: 5, runThreshold: 5 }, false],
        ["below the run threshold in a run", { energy: 1, runThreshold: 50, isRunOngoing: true }, true],
        ["at the threshold in a run", { energy: 5, threshold: 5, runThreshold: 50, isRunOngoing: true }, false],
        ["the booster is missing", { energy: 10, isBoosterMissing: true }, false],
        ["planned spending, whatever else says no",
            { energy: 1, threshold: 100, runThreshold: 100, isTimerExpired: false, isBoosterMissing: true, plannedSpending: 1 }, true],
        ["planned spending without energy", { plannedSpending: 5 }, false],
    ])("%s", (_name, changes, expected) => {
        expect(isFightDue(conditions(changes))).toBe(expected);
    });
});
