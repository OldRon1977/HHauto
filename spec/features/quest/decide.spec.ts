import { chooseQuestAction, PLAYER_STEPS } from "../../../src/features/quest/decide";
import type { QuestConditions } from "../../../src/features/quest/decide";

/** The action; unless a test says otherwise a quest is due and 10 quest energy is above the threshold of 5. */
function choose(need: string, changes: Partial<QuestConditions> = {}) {
    return chooseQuestAction(need, {
        energy: 10,
        threshold: 5,
        plannedSpending: 0,
        money: 1000,
        isMoneyTrusted: true,
        fightEnergy: 10,
        isQuestDue: true,
        hasTrolls: true,
        isBattleMarked: false,
        isTrollBattleOn: false,
        ...changes,
    });
}

describe("chooseQuestAction without a requirement", () => {
    it("takes the step when a quest is due and the energy is above the threshold", () => {
        expect(choose("none", { energy: 6 })).toBe("takeStep");
    });

    it("waits when the energy is not above the threshold", () => {
        expect(choose("none", { energy: 5 })).toBe("wait");
        expect(choose("none", { energy: 4 })).toBe("wait");
    });

    it("takes the step below the threshold when spending is planned", () => {
        expect(choose("none", { energy: 4, plannedSpending: 1 })).toBe("takeStep");
        expect(choose("none", { energy: 4, plannedSpending: 0 })).toBe("wait");
    });

    it("waits when no quest is due, however much energy is spare", () => {
        expect(choose("none", { isQuestDue: false })).toBe("wait");
        expect(choose("none", { isQuestDue: false, plannedSpending: 1 })).toBe("wait");
    });
});

describe("chooseQuestAction for money", () => {
    it("takes the step only with more money than demanded", () => {
        expect(choose("$500", { money: 501 })).toBe("takeStep");
        expect(choose("$500", { money: 500 })).toBe("waitForOthers");
        expect(choose("$500", { money: 499 })).toBe("waitForOthers");
    });

    it("lets the others go on while the money is not trusted", () => {
        expect(choose("$500", { money: 501, isMoneyTrusted: false })).toBe("waitForOthers");
    });

    it("drops a money requirement without a number", () => {
        expect(choose("$abc")).toBe("dropNeed");
    });
});

describe("chooseQuestAction for quest energy", () => {
    it("lets the others go on while the energy is below the demand", () => {
        expect(choose("*8", { energy: 7 })).toBe("waitForOthers");
        expect(choose("*8", { energy: 7, plannedSpending: 1 })).toBe("waitForOthers");
    });

    it("takes the step when the energy just meets the demand and is spare", () => {
        expect(choose("*8", { energy: 8 })).toBe("takeStep");
    });

    it("waits when the energy meets the demand but is not spare", () => {
        expect(choose("*8", { energy: 8, threshold: 8 })).toBe("wait");
        expect(choose("*8", { energy: 8, threshold: 8, plannedSpending: 0 })).toBe("wait");
        expect(choose("*8", { energy: 8, threshold: 8, plannedSpending: 1 })).toBe("takeStep");
    });

    it("does not ask whether a quest is due", () => {
        expect(choose("*8", { isQuestDue: false })).toBe("takeStep");
    });

    it("lets the others go on when the demand has no number", () => {
        expect(choose("*abc")).toBe("waitForOthers");
    });
});

describe("chooseQuestAction for fight energy", () => {
    it("takes the step only with at least the demanded fight energy", () => {
        expect(choose("P4", { fightEnergy: 3 })).toBe("waitForOthers");
        expect(choose("P4", { fightEnergy: 4 })).toBe("takeStep");
        expect(choose("P4", { fightEnergy: 5 })).toBe("takeStep");
    });
});

describe("chooseQuestAction for a battle", () => {
    it("leaves the battle to the trolls when there are none", () => {
        expect(choose("battle", { hasTrolls: false })).toBe("leaveBattleToTrolls");
    });

    it("leaves the battle to the trolls when it is marked and the troll battles are on", () => {
        expect(choose("battle", { isBattleMarked: true, isTrollBattleOn: true })).toBe("leaveBattleToTrolls");
    });

    it("prepares the battle when it is not marked or the troll battles are off", () => {
        expect(choose("battle", { isBattleMarked: false, isTrollBattleOn: false })).toBe("prepareBattle");
        expect(choose("battle", { isBattleMarked: true, isTrollBattleOn: false })).toBe("prepareBattle");
        expect(choose("battle", { isBattleMarked: false, isTrollBattleOn: true })).toBe("prepareBattle");
    });
});

describe("chooseQuestAction for other requirements", () => {
    it("asks the player for the steps only the player can do", () => {
        expect(choose("unknownQuestButton")).toBe("askPlayer");
        expect(choose("outfit")).toBe("askPlayer");
    });

    it("tells the player why the step is theirs", () => {
        expect(PLAYER_STEPS.get("unknownQuestButton")).toBe("the quest shows an unknown button");
        expect(PLAYER_STEPS.get("outfit")).toBe("the quest step requires an outfit change");
    });

    it("reports every other requirement", () => {
        expect(choose("somethingElse")).toBe("reportNeed");
        expect(choose("")).toBe("reportNeed");
    });
});
