import {
    chooseDemotionRank, chooseStayRank, countFights, leaguePromotionCutoff,
} from "../../../src/features/league/decide";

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
});
