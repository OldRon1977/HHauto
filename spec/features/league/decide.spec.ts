import {
    calculateExpectedPoints, chooseDemotionRank, chooseStayRank, compareScores, countFights,
    LeagueOpponent, leaguePromotionCutoff, orderOpponents, SORT_MODE,
} from "../../../src/features/league/decide";
import { BDSMSimu } from "../../../src/mechanics/BDSMSimu";

describe("SORT_MODE", () => {
    it("keeps the numbers that are stored in the settings of the players", () => {
        // The index of the choice in the menu.
        expect(SORT_MODE).toEqual({ displayed: 0, power: 1, calculated: 2 });
    });
});

describe("leaguePromotionCutoff", () => {
    it("returns the top-20 floor for a typical ~100-player bracket (issue #1783)", () => {
        // 15% of 101 = ~15, lower than 20, so the higher rule wins: top 20.
        expect(leaguePromotionCutoff(101)).toBe(20);
        expect(leaguePromotionCutoff(100)).toBe(20);
    });

    it("uses the top-20 floor for small brackets", () => {
        expect(leaguePromotionCutoff(60)).toBe(20);
        expect(leaguePromotionCutoff(20)).toBe(20);
        expect(leaguePromotionCutoff(1)).toBe(20);
    });

    it("uses top 15% once it exceeds 20 (large brackets)", () => {
        expect(leaguePromotionCutoff(200)).toBe(30); // 0.15 * 200 = 30
        expect(leaguePromotionCutoff(140)).toBe(21); // 0.15 * 140 = 21
    });

    it("switches from the floor to 15% around the ~134-player crossover", () => {
        expect(leaguePromotionCutoff(133)).toBe(20); // round(19.95) = 20
        expect(leaguePromotionCutoff(134)).toBe(20); // round(20.1) = 20
        expect(leaguePromotionCutoff(137)).toBe(21); // round(20.55) = 21
    });

    it("falls back to 20 for non-positive or non-finite bracket sizes", () => {
        expect(leaguePromotionCutoff(0)).toBe(20);
        expect(leaguePromotionCutoff(-5)).toBe(20);
        expect(leaguePromotionCutoff(NaN)).toBe(20);
        expect(leaguePromotionCutoff(Infinity)).toBe(20);
    });
});

describe("chooseDemotionRank", () => {
    it("takes the place 14 above the end, or 15 for a player below that one", () => {
        // 30 rows: total 31. 31 - 14 = 17; 31 - 15 = 16.
        expect(chooseDemotionRank(16, 30, false)).toBe(17);
        expect(chooseDemotionRank(17, 30, false)).toBe(16);
    });

    it("counts one player more on a narrow screen", () => {
        // Total 32: 32 - 14 = 18.
        expect(chooseDemotionRank(16, 30, true)).toBe(18);
    });
});

describe("chooseStayRank", () => {
    it("takes the place below the last that goes up, or that one for a player below it", () => {
        // 30 players: the first 20 go up.
        expect(chooseStayRank(20, 30)).toBe(21);
        expect(chooseStayRank(21, 30)).toBe(20);
        // 200 players: the first 30.
        expect(chooseStayRank(60, 200)).toBe(30);
    });
});

describe("countFights", () => {
    const state = { available: 3, energy: 5, threshold: 2, score: 100, maxPointsPerFight: 40, maxStay: -1 };

    it("fights all open ones when the energy above the threshold covers them", () => {
        // 5 >= 3 + 2.
        expect(countFights(state)).toBe(3);
        expect(countFights({ ...state, energy: 4 })).toBe(1);
    });

    it("fights once when the fights together could reach the limit", () => {
        // 100 + 3 * 40 = 220.
        expect(countFights({ ...state, maxStay: 220 })).toBe(1);
        expect(countFights({ ...state, maxStay: 221 })).toBe(3);
        expect(countFights({ ...state, maxStay: 0 })).toBe(3);
    });

    it("counts one fight with no or one open", () => {
        expect(countFights({ ...state, available: 0 })).toBe(1);
        expect(countFights({ ...state, available: 1 })).toBe(1);
    });

    it("fights both at once with exactly two open", () => {
        // 5 >= 2 + 2.
        expect(countFights({ ...state, available: 2 })).toBe(2);
    });

    it("fights once when even the smallest limit is already reached", () => {
        // 100 + 3 * 40 = 220, above the limit of 1.
        expect(countFights({ ...state, maxStay: 1 })).toBe(1);
    });
});

describe("calculateExpectedPoints", () => {
    it("weighs each point value with its probability, from a loss with 3 to a win with 25", () => {
        // 25 * 0.5 + 13 * 0.25 + 3 * 0.25 = 12.5 + 3.25 + 0.75.
        expect(calculateExpectedPoints(new BDSMSimu({ 25: 0.5, 13: 0.25, 3: 0.25 }))).toBe(16.5);
    });

    it("expects 0 points without a point distribution", () => {
        const simu = { points: undefined } as unknown as BDSMSimu;
        expect(calculateExpectedPoints(simu)).toBe(0);
    });
});

describe("orderOpponents", () => {
    const opponent = (opponent_id: number, power: number, simuPoints: number): LeagueOpponent => ({
        opponent_id,
        nickname: "Player_1000",
        power,
        simuPoints,
        simu: new BDSMSimu(),
    });
    const page = [opponent(1, 23, 10), opponent(2, 32, 12), opponent(3, 28, 20), opponent(4, 25, 15)];
    const ids = (opponents: LeagueOpponent[]) => opponents.map((o) => o.opponent_id);

    it("puts the most points first", () => {
        // 20, 15, 12, 10.
        expect(ids(orderOpponents(page, "points"))).toEqual([3, 4, 2, 1]);
    });

    it("puts the power next to 26 first, from either side", () => {
        // Distances: 25 -> 1, 28 -> 2, 23 -> 3, 32 -> 6.
        expect(ids(orderOpponents(page, "power"))).toEqual([4, 3, 1, 2]);
    });

    it("keeps the order of the page", () => {
        expect(ids(orderOpponents(page, "page"))).toEqual([1, 2, 3, 4]);
    });

    it("leaves the given list as it is", () => {
        orderOpponents(page, "points");
        orderOpponents(page, "power");
        expect(ids(page)).toEqual([1, 2, 3, 4]);
    });
});

describe("compareScores", () => {
    it("puts the better chance first, and the more points among equal chances", () => {
        const scores = [
            { chance: 50, points: 20 },
            { chance: 80, points: 5 },
            { chance: 50, points: 22 },
            { chance: 30, points: 25 },
        ];
        expect([...scores].sort(compareScores)).toEqual([
            { chance: 80, points: 5 },
            { chance: 50, points: 22 },
            { chance: 50, points: 20 },
            { chance: 30, points: 25 },
        ]);
    });
});
