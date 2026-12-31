import { areSameTeams, buildTeams, type BuildWishes } from "../../../src/features/pentaDrill/teamBuild";
import type { PentaDrillCandidate } from "../../../src/game/pentaDrillPage";
import { getAwakeningCost, getLevelCap } from "../../../src/mechanics/girlAwakening";

const girl = (id: number, rarity: string, level: number, awakeningLevel: number, xp = level * 100): PentaDrillCandidate =>
    ({ id, name: `Girl ${id}`, rarity, element: "sun", level, xp, awakeningLevel });

const wishes = (changes: Partial<BuildWishes> = {}): BuildWishes =>
    ({ rarity: "any", level: "high", canBeAwakened: () => false, gems: {}, ...changes });

/** Replaces one finished girl and says who came. */
function whoComes(candidates: PentaDrillCandidate[], changes: Partial<BuildWishes>, places = 1) {
    const finished = Array.from({ length: places }, (_none, i) => girl(900 + i, "mythic", 750, 10));
    const build = buildTeams([{ id: 1, slot: 1, girls: finished.map(({ id }) => id) }], [...finished, ...candidates], wishes(changes));
    return build.swaps.map((swap) => swap.in.id);
}

describe("the automatic teams of the penta drill", () => {
    it("replaces only who gains nothing, in the same place", () => {
        const teams = [{ id: 1, slot: 1, girls: [1, 2, 3] }, { id: 2, slot: 2, girls: [4, 5] }];
        const build = buildTeams(teams, [
            girl(1, "rare", 200, 0), girl(2, "rare", 250, 0), girl(3, "rare", 299, 1), girl(4, "mythic", 750, 10), girl(5, "rare", 10, 0),
            girl(6, "rare", 100, 0), girl(7, "rare", 90, 0), girl(8, "rare", 80, 0),
        ], wishes());
        expect(build.teams).toEqual([{ id: 1, slot: 1, girls: [1, 6, 3] }, { id: 2, slot: 2, girls: [7, 5] }]);
        expect(build.swaps.map((swap) => swap.out.id)).toEqual([2, 4]);
        expect(build.left).toBe(0);
        expect(teams[0].girls).toEqual([1, 2, 3]);
    });

    it("counts the places nobody is left for", () => {
        const build = buildTeams([{ id: 1, slot: 1, girls: [1, 2] }],
            [girl(1, "rare", 750, 10), girl(2, "rare", 750, 10), girl(3, "rare", 5, 0), girl(4, "rare", 750, 10)], wishes());
        expect(build.teams[0].girls).toEqual([3, 2]);
        expect(build.left).toBe(1);
    });

    it("leaves a girl alone who is not in the list", () => {
        expect(buildTeams([{ id: 1, slot: 1, girls: [1] }], [girl(3, "rare", 5, 0)], wishes()).swaps).toEqual([]);
    });

    const mixed = [
        girl(1, "starting", 60, 0), girl(2, "rare", 90, 0), girl(3, "epic", 20, 0),
        girl(4, "legendary", 30, 0), girl(5, "mythic", 10, 0), girl(6, "common", 70, 0),
    ];
    it.each([
        ["any", [2, 6, 1, 4, 3, 5]],
        ["mythicFirst", [5, 2, 6, 1, 4, 3]],
        ["legendaryFirst", [4, 2, 6, 1, 3, 5]],
        ["mythicToCommon", [5, 4, 3, 2, 6, 1]],
        ["commonToMythic", [6, 1, 2, 3, 4, 5]],
        ["onlyMythic", [5]],
        ["onlyLegendary", [4]],
        ["onlyEpic", [3]],
        ["onlyRare", [2]],
        ["onlyCommon", [6, 1]],
    ] as const)("rarity %s", (rarity, expected) => {
        expect(whoComes(mixed, { rarity }, 6)).toEqual(expected);
    });

    it.each([
        ["low", [1, 2, 3]],
        ["high", [3, 2, 1]],
        // Missing: 1 000 000, 330 000 and 20 000.
        ["almostFinished", [3, 1, 2]],
    ] as const)("level %s", (level, expected) => {
        const girls = [girl(1, "common", 100, 0, 28_370), girl(2, "mythic", 600, 8, 432_338), girl(3, "legendary", 740, 10, 553_149)];
        expect(whoComes(girls, { level }, 3)).toEqual(expected);
    });

    it("takes the one with more experience at the same level when high comes first", () => {
        expect(whoComes([girl(1, "rare", 100, 0, 5), girl(2, "rare", 100, 0, 9)], { level: "high" })).toEqual([2]);
    });

    describe("with girls at their cap", () => {
        const atCap = [girl(1, "common", 250, 0), girl(2, "common", 250, 0), girl(3, "common", 100, 0)];

        it("passes them over when they can't be awakened", () => {
            expect(whoComes(atCap, {}, 2)).toEqual([3]);
        });

        it("takes them when they can", () => {
            expect(whoComes(atCap, { canBeAwakened: ({ id, cap }) => id === 2 && cap === 250 }, 2)).toEqual([2, 3]);
        });

        it("spends the gems of an element once", () => {
            expect(whoComes(atCap, { canBeAwakened: () => true, gems: { sun: 79 } }, 2)).toEqual([1, 3]);
        });

        it("keeps a girl in the team who can still be awakened", () => {
            const build = buildTeams([{ id: 1, slot: 1, girls: [1] }], atCap, wishes({ canBeAwakened: () => true }));
            expect(build.swaps).toEqual([]);
        });
    });

    it("tells teams apart by girls and places", () => {
        const teams = [{ id: 1, slot: 1, girls: [1, 2] }, { id: 2, slot: 2, girls: [3] }];
        expect(areSameTeams(teams, [...teams].reverse())).toBe(true);
        expect(areSameTeams(teams, [{ id: 1, slot: 1, girls: [2, 1] }, teams[1]])).toBe(false);
    });
});

describe("cap and gems by the number of awakenings", () => {
    it.each([[0, 250, 40], [2, 350, 80], [9, 700, 500], [10, 750, 0]])("%i awakenings", (count, cap, cost) => {
        expect(getLevelCap(count)).toBe(cap);
        expect(getAwakeningCost("common", count)).toBe(cost);
    });

    it("multiplies by rarity", () => {
        expect(["starting", "rare", "epic", "legendary", "mythic"].map((rarity) => getAwakeningCost(rarity, 4)))
            .toEqual([125, 250, 375, 500, 625]);
    });
});
