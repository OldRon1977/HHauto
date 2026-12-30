import { isFightDue, isOnlyEnergyMissing } from "../../../src/features/troll/decide";
import type { FightConditions, WantedGirl } from "../../../src/features/troll/decide";

/** Unless a test says otherwise the battles are on and 10 energy is above the 5 to keep. */
function conditions(changes: Partial<FightConditions> = {}): FightConditions {
    return {
        energy: 10,
        threshold: 5,
        runThreshold: 0,
        isRunOngoing: false,
        missingEnergy: 0,
        isBattleOn: true,
        isQuestBattleWanted: false,
        plannedSpending: 0,
        girls: [],
        ...changes,
    };
}

/** A girl who only fights with spare energy and is not waited for. */
function girl(changes: Partial<WantedGirl> = {}): WantedGirl {
    return { mayUseKeptEnergy: false, canBuyFights: false, isWaitedFor: false, ...changes };
}

describe("isFightDue for spare energy", () => {
    it("needs more energy than the threshold", () => {
        expect(isFightDue(conditions({ energy: 6 }))).toBe(true);
        expect(isFightDue(conditions({ energy: 5 }))).toBe(false);
        expect(isFightDue(conditions({ energy: 4 }))).toBe(false);
    });

    it("begins a run at the run threshold itself", () => {
        expect(isFightDue(conditions({ energy: 7, runThreshold: 8 }))).toBe(false);
        expect(isFightDue(conditions({ energy: 8, runThreshold: 8 }))).toBe(true);
        expect(isFightDue(conditions({ energy: 9, runThreshold: 8 }))).toBe(true);
    });

    it("goes on with a run below the run threshold, but only above the threshold", () => {
        expect(isFightDue(conditions({ energy: 6, runThreshold: 8, isRunOngoing: true }))).toBe(true);
        expect(isFightDue(conditions({ energy: 5, runThreshold: 8, isRunOngoing: true }))).toBe(false);
    });
});

describe("isFightDue for the normal battle", () => {
    it("is off when the battles are off", () => {
        expect(isFightDue(conditions({ isBattleOn: false }))).toBe(false);
        expect(isFightDue(conditions({ isBattleOn: false, plannedSpending: 1, isQuestBattleWanted: true }))).toBe(false);
    });

    it("never fights without energy, not even for planned spending", () => {
        expect(isFightDue(conditions({ energy: 0, plannedSpending: 1, isQuestBattleWanted: true }))).toBe(false);
    });

    it("fights for planned spending below the threshold and the missing energy", () => {
        expect(isFightDue(conditions({ energy: 1, missingEnergy: 3, plannedSpending: 1 }))).toBe(true);
        expect(isFightDue(conditions({ energy: 1, missingEnergy: 3, plannedSpending: 0 }))).toBe(false);
    });

    it("needs at least the energy a fight was missing", () => {
        expect(isFightDue(conditions({ energy: 10, missingEnergy: 11 }))).toBe(false);
        expect(isFightDue(conditions({ energy: 10, missingEnergy: 10 }))).toBe(true);
        expect(isFightDue(conditions({ energy: 10, missingEnergy: 9 }))).toBe(true);
    });

    it("uses kept energy for a wanted quest battle", () => {
        expect(isFightDue(conditions({ energy: 1, isQuestBattleWanted: true }))).toBe(true);
    });

    it("does not let a quest battle overrule the missing energy", () => {
        expect(isFightDue(conditions({ energy: 2, missingEnergy: 3, isQuestBattleWanted: true }))).toBe(false);
    });
});

describe("isFightDue for wanted girls", () => {
    /** Only the girls can make a fight due. */
    function isDueFor(girls: WantedGirl[], energy: number) {
        return isFightDue(conditions({ isBattleOn: false, energy, girls }));
    }

    it("fights for a girl with spare energy only", () => {
        expect(isDueFor([girl()], 6)).toBe(true);
        expect(isDueFor([girl()], 5)).toBe(false);
    });

    it("fights without energy for a girl whose fights can be bought", () => {
        expect(isDueFor([girl({ canBuyFights: true })], 0)).toBe(true);
    });

    it("uses any energy for a girl who may use the kept energy", () => {
        expect(isDueFor([girl({ mayUseKeptEnergy: true })], 0)).toBe(false);
        expect(isDueFor([girl({ mayUseKeptEnergy: true })], 1)).toBe(true);
    });

    it("needs only one of several girls to allow a fight", () => {
        expect(isDueFor([girl(), girl({ mayUseKeptEnergy: true }), girl()], 1)).toBe(true);
        expect(isDueFor([girl(), girl()], 1)).toBe(false);
    });
});

describe("isOnlyEnergyMissing", () => {
    it("is true without energy when the battles are on", () => {
        expect(isOnlyEnergyMissing(conditions({ energy: 0 }))).toBe(true);
    });

    it("is false with any energy, even below the threshold", () => {
        expect(isOnlyEnergyMissing(conditions({ energy: 1 }))).toBe(false);
    });

    it("is false when a fight is due without energy", () => {
        expect(isOnlyEnergyMissing(conditions({ energy: 0, girls: [girl({ canBuyFights: true })] }))).toBe(false);
    });

    it("is true with the battles off when one of the girls is waited for", () => {
        const girls = [girl(), girl({ isWaitedFor: true })];
        expect(isOnlyEnergyMissing(conditions({ energy: 0, isBattleOn: false, girls }))).toBe(true);
    });

    it("is false with the battles off when no girl is waited for", () => {
        expect(isOnlyEnergyMissing(conditions({ energy: 0, isBattleOn: false }))).toBe(false);
        expect(isOnlyEnergyMissing(conditions({ energy: 0, isBattleOn: false, girls: [girl()] }))).toBe(false);
    });
});
