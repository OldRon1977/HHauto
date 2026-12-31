// decide.ts -- what the block of the quests does about what the quest waits for.

export type QuestAction =
    | "takeStep"
    | "wait"
    /** Like wait, and the rest must not wait for the quest energy to be spent. */
    | "waitForOthers"
    /** The battle a step demands is to be marked or fought. */
    | "prepareBattle"
    /** Nothing to do, but the quest page may stay open. */
    | "leaveBattleToTrolls"
    | "askPlayer"
    | "dropNeed"
    | "reportNeed";

export interface QuestConditions {
    /** Quest energy. */
    energy: number;
    threshold: number;
    plannedSpending: number;
    money: number;
    /** False for a while after the game has refused a step the money seemed to be enough for. */
    isMoneyTrusted: boolean;
    fightEnergy: number;
    /** Whether main or side quests are due. */
    isQuestDue: boolean;
    hasTrolls: boolean;
    isBattleMarked: boolean;
    /** Whether the player has the troll battles on, so that their block fights the marked battle. */
    isTrollBattleOn: boolean;
}

/** The steps only the player can do, and why. */
export const PLAYER_STEPS: ReadonlyMap<string, string> = new Map([
    ["unknownQuestButton", "the quest shows an unknown button"],
    ["outfit", "the quest step requires an outfit change"],
]);

/** @param need The text of questRequirement (mechanics/questNeeds.ts). */
export function chooseQuestAction(need: string, conditions: QuestConditions): QuestAction {
    const { energy, money, fightEnergy } = conditions;
    if (need === "none") return conditions.isQuestDue && isEnergySpare(conditions) ? "takeStep" : "wait";
    if (need === "battle") return chooseBattleAction(conditions);
    if (PLAYER_STEPS.has(need)) return "askPlayer";

    const amount = Number(need.slice(1));
    switch (need[0]) {
        case "$":
            if (Number.isNaN(amount)) return "dropNeed";
            return conditions.isMoneyTrusted && amount < money ? "takeStep" : "waitForOthers";
        case "*":
            if (!(amount <= energy)) return "waitForOthers";
            return isEnergySpare(conditions) ? "takeStep" : "wait";
        case "P":
            return fightEnergy < amount ? "waitForOthers" : "takeStep";
        default:
            return "reportNeed";
    }
}

/** Above what the player keeps, or to be spent before the rest anyway. */
function isEnergySpare({ energy, threshold, plannedSpending }: QuestConditions): boolean {
    return energy > threshold || plannedSpending > 0;
}

function chooseBattleAction({ hasTrolls, isBattleMarked, isTrollBattleOn }: QuestConditions): QuestAction {
    if (!hasTrolls) return "leaveBattleToTrolls";
    // With the troll battles off nobody else fights it. The mark alone must not
    // end the attempts: a fight that did not happen would never be tried again.
    return isBattleMarked && isTrollBattleOn ? "leaveBattleToTrolls" : "prepareBattle";
}
