import { calculateTeamOrder, chooseStep, chooseTeam, EventTab } from "../../../src/features/bossBang/decide";

describe("Boss Bang: calculateTeamOrder", () => {
    it.each([
        { name: "goes down from team 5", firstTeam: 5, order: [4, 3, 2, 1, 0] },
        { name: "goes up from team 1", firstTeam: 1, order: [0, 1, 2, 3, 4] },
        { name: "goes down from a middle team, then on from the last one", firstTeam: 3, order: [2, 1, 0, 4, 3] },
        { name: "reads a number that is none as team 5", firstTeam: NaN, order: [4, 3, 2, 1, 0] },
        { name: "reads a number above the teams as team 5", firstTeam: 9, order: [4, 3, 2, 1, 0] },
        { name: "reads a number below the teams as team 1", firstTeam: -2, order: [0, 1, 2, 3, 4] },
    ])("$name", ({ firstTeam, order }) => {
        expect(calculateTeamOrder(firstTeam)).toEqual(order);
    });
});

describe("Boss Bang: chooseTeam", () => {
    it("takes the first team of the order that can fight", () => {
        expect(chooseTeam(5, [0, 1, 2, 3])).toBe(3);
        expect(chooseTeam(1, [0, 1, 2, 3])).toBe(0);
    });

    it("finds none when no team can fight", () => {
        expect(chooseTeam(5, [])).toBe(-1);
    });
});

describe("Boss Bang: chooseStep", () => {
    const fightingTab: EventTab = {
        isBelowRequirements: false,
        hasChest: false,
        isPotionGoalReached: false,
        hasEmptySlot: false,
        hasBangButton: true,
        readyTeams: [0, 1, 2, 3, 4],
    };

    it.each<{ name: string; changes: Partial<EventTab>; step: string }>([
        { name: "fights once the five teams stand", changes: {}, step: "fight" },
        { name: "fights with team 1 alone", changes: { readyTeams: [0] }, step: "fight" },
        { name: "builds while a slot is empty", changes: { readyTeams: [0, 1], hasEmptySlot: true }, step: "build" },
        { name: "claims a waiting chest before it builds", changes: { hasChest: true, hasEmptySlot: true }, step: "claim" },
        { name: "claims a waiting chest after the last potion", changes: { hasChest: true, isPotionGoalReached: true }, step: "claim" },
        { name: "is done when every team is tired, without reviving one", changes: { readyTeams: [] }, step: "done" },
        { name: "is done at 100 potions once the chests are claimed", changes: { isPotionGoalReached: true }, step: "done" },
        { name: "is done without a button to fight", changes: { hasBangButton: false }, step: "done" },
        { name: "is blocked below the requirements", changes: { isBelowRequirements: true, readyTeams: [] }, step: "blocked" },
    ])("$name", ({ changes, step }) => {
        expect(chooseStep({ ...fightingTab, ...changes }, 5)).toBe(step);
    });
});
