import {
    blockPlannedSpending, clearPlannedSpendings, countPlannedSpending, isSpendingBlocked, planSpendings,
    readPlannedSpending, readTotalPlannedSpending,
} from "../../src/mechanics/paranoiaSpendings";
import { storeSpendingPlan } from "../testHelpers/SpendingPlan";

const PLAN_KEY = "HHAuto_Temp_paranoiaSpendings";
const LEAGUE_BLOCK_KEY = "HHAuto_Temp_paranoiaLeagueBlocked";
const QUEST_BLOCK_KEY = "HHAuto_Temp_paranoiaQuestBlocked";

describe("paranoiaSpendings", () => {
    beforeEach(() => sessionStorage.clear());

    describe("reading the plan", () => {
        it("tells a missing plan from one that is spent", () => {
            expect(readTotalPlannedSpending()).toBeUndefined();
            storeSpendingPlan({});
            expect(readTotalPlannedSpending()).toBe(0);
        });

        it("adds up all energies", () => {
            storeSpendingPlan({ quest: 10, challenge: 5, fight: 3 });
            expect(readTotalPlannedSpending()).toBe(18); // 10 + 5 + 3
        });

        it("reads one energy, 0 when it is not planned", () => {
            expect(readPlannedSpending("challenge")).toBe(0);
            storeSpendingPlan({ quest: 10, challenge: 5 });
            expect(readPlannedSpending("challenge")).toBe(5);
            expect(readPlannedSpending("fight")).toBe(0);
        });

        it("takes an endless number, stored as null, for 0", () => {
            sessionStorage.setItem(PLAN_KEY, '{"dataType":"Map","value":[["fight",null],["kiss",2]]}');
            expect(readPlannedSpending("fight")).toBe(0);
            expect(readTotalPlannedSpending()).toBe(2);
        });

        it("takes an unreadable plan for a spent one, so that the rest starts", () => {
            sessionStorage.setItem(PLAN_KEY, "{broken");
            expect(readTotalPlannedSpending()).toBe(0);
        });
    });

    describe("blocking an energy", () => {
        it("leaves a blocked quest out", () => {
            storeSpendingPlan({ quest: 10, challenge: 5 });
            sessionStorage.setItem(QUEST_BLOCK_KEY, "true");
            expect(readTotalPlannedSpending()).toBe(5);
            expect(readPlannedSpending("quest")).toBe(0);
        });

        it("leaves a blocked league out", () => {
            storeSpendingPlan({ quest: 10, challenge: 5 });
            sessionStorage.setItem(LEAGUE_BLOCK_KEY, "true");
            expect(readTotalPlannedSpending()).toBe(10);
            expect(readPlannedSpending("challenge")).toBe(0);
        });

        it("leaves a blocked pantheon out", () => {
            storeSpendingPlan({ quest: 10, worship: 5 });
            blockPlannedSpending("worship");
            expect(readTotalPlannedSpending()).toBe(10);
            expect(readPlannedSpending("worship")).toBe(0);
        });

        it("reaches 0 once the last planned energy is blocked", () => {
            // This is what the blocks are for. flipParanoia takes a total of 0
            // for "the spend-down is done" and goes into hiding, without the
            // energy ever being spent.
            storeSpendingPlan({ challenge: 2 });
            blockPlannedSpending("challenge");
            expect(readTotalPlannedSpending()).toBe(0);
        });

        it("stores each block under its own key", () => {
            blockPlannedSpending("quest");
            expect(sessionStorage.getItem(QUEST_BLOCK_KEY)).toBe("true");
            expect(isSpendingBlocked("quest")).toBe(true);
            expect(isSpendingBlocked("challenge")).toBe(false);
            blockPlannedSpending("challenge");
            expect(sessionStorage.getItem(LEAGUE_BLOCK_KEY)).toBe("true");
        });
    });

    it("stores a plan in the format older versions wrote", () => {
        planSpendings(new Map([["challenge", 2], ["kiss", 1]]));
        expect(sessionStorage.getItem(PLAN_KEY)).toBe('{"dataType":"Map","value":[["challenge",2],["kiss",1]]}');
    });

    describe("counting spent points", () => {
        it("takes them off the plan", () => {
            storeSpendingPlan({ fight: 5, kiss: 2 });
            countPlannedSpending("fight", 3);
            expect(sessionStorage.getItem(PLAN_KEY)).toBe('{"dataType":"Map","value":[["fight",2],["kiss",2]]}');
        });

        it("drops an energy that is spent, also when more was spent than planned", () => {
            storeSpendingPlan({ fight: 5, kiss: 2 });
            countPlannedSpending("fight", 5);
            countPlannedSpending("kiss", 3);
            expect(sessionStorage.getItem(PLAN_KEY)).toBe('{"dataType":"Map","value":[]}');
        });

        it("ignores an energy that is not planned", () => {
            storeSpendingPlan({ fight: 5 });
            countPlannedSpending("drill", 1);
            expect(sessionStorage.getItem(PLAN_KEY)).toBe('{"dataType":"Map","value":[["fight",5]]}');
        });

        it("creates no plan where there is none", () => {
            countPlannedSpending("fight", 1);
            expect(sessionStorage.getItem(PLAN_KEY)).toBeNull();
        });

        it("keeps a blocked energy in the stored plan", () => {
            storeSpendingPlan({ quest: 4, fight: 5 });
            blockPlannedSpending("quest");
            countPlannedSpending("fight", 1);
            expect(sessionStorage.getItem(PLAN_KEY)).toBe('{"dataType":"Map","value":[["quest",4],["fight",4]]}');
        });
    });

    it("forgets the blocks along with the plan", () => {
        // A feature blocked in one period has to be asked again in the next.
        storeSpendingPlan({ quest: 10 });
        blockPlannedSpending("quest");
        blockPlannedSpending("challenge");
        clearPlannedSpendings();
        expect(sessionStorage.getItem(PLAN_KEY)).toBeNull();
        expect(sessionStorage.getItem(QUEST_BLOCK_KEY)).toBeNull();
        expect(sessionStorage.getItem(LEAGUE_BLOCK_KEY)).toBeNull();
    });
});
