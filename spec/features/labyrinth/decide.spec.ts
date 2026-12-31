import {
    buildPathsFromMatrix,
    chooseEasiestPath,
    chooseNextHex,
    chooseRelic,
    filterPathsWithTreasure,
    getDifficulty,
    NextHexState,
    sortPathsByDifficulty,
} from "../../../src/features/labyrinth/decide";
import type { LabyBoardHex } from "../../../src/game/labyrinthPage";

const hex = (type: string, over: Partial<LabyBoardHex> = {}): LabyBoardHex =>
    ({ row: 1, id: 1, type, done: false, selectable: true, power: 0, ...over });

/** A hex with a name, to tell it apart in a path. */
const cell = (name: string, type = "opponent_super_easy") => Object.assign(hex(type), { name });
const names = (path: LabyBoardHex[]) => path.map((c) => (c as ReturnType<typeof cell>).name);

describe("getDifficulty", () => {
    it.each([
        ["opponent_super_easy", 0], ["opponent_easy", 1], ["opponent_medium", 2], ["opponent_hard", 3],
        ["opponent_boss", 4], ["treasure", -3], ["shrine", 0], ["hero", 0], ["", 0],
    ])("%s counts %i", (type, difficulty) => {
        expect(getDifficulty(type)).toBe(difficulty);
    });
});

describe("buildPathsFromMatrix", () => {
    it("returns no paths for an empty matrix", () => {
        expect(buildPathsFromMatrix([])).toEqual([]);
    });

    it("returns a single path for a one-row matrix (also the boss row)", () => {
        const a = cell("A");
        expect(buildPathsFromMatrix([[a]])).toEqual([[a]]);
    });

    it("walks a 1-2-1 matrix and produces both branches", () => {
        const paths = buildPathsFromMatrix([[cell("S")], [cell("L"), cell("R")], [cell("B")]]);
        expect(paths.map(names)).toEqual([["S", "L", "B"], ["S", "R", "B"]]);
    });

    it("walks a 2-3-2-1 matrix preserving adjacency rules", () => {
        // 2 cells -> 3 cells: 0 -> [0,1], 1 -> [1,2]
        // 3 cells -> 2 cells: 0 -> [0], 1 -> [0,1], 2 -> [1]
        // 2 cells -> 1 cell:  every cell -> [0]
        const r0 = [cell("a"), cell("b")];
        const r1 = [cell("c"), cell("d"), cell("e")];
        const r2 = [cell("f"), cell("g")];
        const paths = buildPathsFromMatrix([r0, r1, r2, [cell("B")]]);
        // start a -> {c, d}; from c -> f; from d -> {f, g}
        // start b -> {d, e}; from d -> {f, g}; from e -> g
        expect(paths.map((p) => names(p).join(""))).toEqual(["acfB", "adfB", "adgB", "bdfB", "bdgB", "begB"]);
    });

    it("skips empty leading rows and starts from the first populated row", () => {
        const paths = buildPathsFromMatrix([[], [], [cell("A")], [cell("B")]]);
        expect(paths.map(names)).toEqual([["A", "B"]]);
    });
});

describe("filterPathsWithTreasure", () => {
    it("returns an empty list when no path has any treasure", () => {
        expect(filterPathsWithTreasure([[cell("a"), cell("b")], [cell("c"), cell("d")]])).toEqual([]);
    });

    it("keeps only paths that contain at least one treasure", () => {
        const t = cell("t", "treasure");
        const a = cell("a");
        const b = cell("b");
        expect(filterPathsWithTreasure([[a, b], [a, t], [t, b]])).toEqual([[a, t], [t, b]]);
    });

    it("keeps paths that have multiple treasures", () => {
        const t1 = cell("t1", "treasure");
        const t2 = cell("t2", "treasure");
        expect(filterPathsWithTreasure([[t1, t2]])).toEqual([[t1, t2]]);
    });
});

describe("sortPathsByDifficulty", () => {
    it("sorts paths ascending by the sum of the difficulties", () => {
        const easy = [cell("e1", "opponent_easy"), cell("e2", "opponent_easy")];
        const mid = [cell("m1", "opponent_medium"), cell("m2", "opponent_medium")];
        const hard = [cell("h1", "opponent_hard"), cell("h2", "opponent_hard")];
        const paths = [hard, easy, mid];
        sortPathsByDifficulty(paths);
        expect(paths.map((p) => names(p)[0])).toEqual(["e1", "m1", "h1"]);
    });

    it("sorts a single-cell-per-path matrix by the lone difficulty value", () => {
        const paths = [[cell("h", "opponent_boss")], [cell("m", "opponent_hard")], [cell("e", "opponent_easy")]];
        sortPathsByDifficulty(paths);
        expect(paths.map((p) => names(p)[0])).toEqual(["e", "m", "h"]);
    });
});

describe("chooseNextHex", () => {
    const enemy = (over: Partial<LabyBoardHex> = {}) => hex("opponent_super_easy", over);
    const state = (over: Partial<NextHexState> = {}): NextHexState =>
        ({ options: [], hasWoundedGirl: false, floor: 1, ...over });

    it("returns undefined on an empty options list", () => {
        expect(chooseNextHex(state())).toBeUndefined();
    });

    it("takes the first shrine that can be entered when there is nothing else", () => {
        // Shrines are dropped on floor 1.
        const closed = hex("shrine", { selectable: false });
        const first = hex("shrine");
        expect(chooseNextHex(state({ options: [closed, first, hex("shrine")] }))).toBe(first);
    });

    it("chooses nothing when no option can be entered", () => {
        expect(chooseNextHex(state({ options: [enemy({ selectable: false })] }))).toBeUndefined();
    });

    it.each([
        { type: "treasure", floor: 5, hasWoundedGirl: false },
        { type: "shrine", floor: 5, hasWoundedGirl: true },
        { type: "opponent_easy", floor: 1, hasWoundedGirl: false },
    ])("is not kept from the weaker opponent by a closed $type", ({ type, floor, hasWoundedGirl }) => {
        const weaker = enemy({ power: 50 });
        const options = [hex(type, { selectable: false }), enemy({ power: 200 }), weaker];
        expect(chooseNextHex(state({ options, floor, hasWoundedGirl }))).toBe(weaker);
    });

    it("drops shrines on floor < 3 even with wounded girls", () => {
        const opponent = enemy({ power: 50 });
        const chosen = chooseNextHex(state({
            options: [hex("shrine"), opponent], hasWoundedGirl: true, floor: 2,
        }));
        expect(chosen).toBe(opponent);
    });

    it("drops shrines on floor >= 3 when no girl is wounded", () => {
        const opponent = enemy({ power: 50 });
        const chosen = chooseNextHex(state({ options: [hex("shrine"), opponent], floor: 5 }));
        expect(chosen).toBe(opponent);
    });

    it("keeps only shrines on floor >= 3 when at least one girl is wounded", () => {
        const shrine = hex("shrine");
        const chosen = chooseNextHex(state({ options: [enemy({ power: 50 }), shrine], hasWoundedGirl: true, floor: 5 }));
        expect(chosen).toBe(shrine);
    });

    it("keeps only treasures when at least one is present", () => {
        const treasure = hex("treasure");
        expect(chooseNextHex(state({ options: [enemy({ power: 50 }), treasure] }))).toBe(treasure);
    });

    it("keeps only easy opponents on floor < 3", () => {
        const easy = hex("opponent_easy", { power: 100 });
        const medium = hex("opponent_medium", { power: 50 });
        expect(chooseNextHex(state({ options: [medium, easy] }))).toBe(easy);
    });

    it("picks the weaker opponent on floor >= 3 whatever its difficulty", () => {
        const hard = hex("opponent_hard", { power: 100 });
        const easy = hex("opponent_easy", { power: 150 });
        expect(chooseNextHex(state({ options: [easy, hard], floor: 5 }))).toBe(hard);
    });

    it("picks non-opponent over opponent", () => {
        const other = hex("hero", { power: 200 });
        expect(chooseNextHex(state({ options: [enemy({ power: 50 }), other], floor: 5 }))).toBe(other);
    });

    it("picks lower power between two opponents", () => {
        const weaker = enemy({ power: 50 });
        expect(chooseNextHex(state({ options: [enemy({ power: 200 }), weaker], floor: 5 }))).toBe(weaker);
    });

    it("puts a shrine before a treasure from floor 3 on", () => {
        const shrine = hex("shrine");
        const chosen = chooseNextHex(state({ options: [hex("treasure"), shrine], hasWoundedGirl: true, floor: 3 }));
        expect(chosen).toBe(shrine);
    });

    it("drops the easy bias on floor 3", () => {
        const medium = hex("opponent_medium", { power: 50 });
        const easy = hex("opponent_easy", { power: 100 });
        expect(chooseNextHex(state({ options: [medium, easy], floor: 3 }))).toBe(medium);
    });

    it("skips a weaker option that is not selectable", () => {
        const open = enemy({ power: 50 });
        expect(chooseNextHex(state({ options: [enemy({ selectable: false, power: 10 }), open], floor: 5 }))).toBe(open);
    });

    it("takes the first of two equally strong opponents", () => {
        const first = enemy({ power: 50 });
        expect(chooseNextHex(state({ options: [first, enemy({ power: 50 })], floor: 5 }))).toBe(first);
    });

    it("keeps the first opponent against a stronger one", () => {
        const first = enemy({ power: 50 });
        expect(chooseNextHex(state({ options: [first, enemy({ power: 200 })], floor: 5 }))).toBe(first);
    });

    it("keeps a non-opponent against a later opponent", () => {
        const other = hex("hero", { power: 200 });
        expect(chooseNextHex(state({ options: [other, enemy({ power: 50 })], floor: 5 }))).toBe(other);
    });
});

describe("chooseEasiestPath", () => {
    const board = (c: string) => [
        [cell("a", "opponent_hard"), cell("b")],
        [cell("c", c), cell("d", "opponent_easy"), cell("e")],
        [cell("f", "opponent_medium"), cell("g")],
    ];

    it("takes a path with a treasure over an easier one without", () => {
        expect(names(chooseEasiestPath(board("treasure"))).join("")).toBe("acf");
    });

    it("takes the easiest path without a treasure", () => {
        expect(names(chooseEasiestPath(board("opponent_super_easy"))).join("")).toBe("beg");
    });

    it("returns an empty path for an empty matrix", () => {
        expect(chooseEasiestPath([])).toEqual([]);
    });
});

describe("chooseRelic", () => {
    // Rarity 1 to 5, "g" for a relic for one girl, "e" for one with an element.
    const relic = (spec: string) => ({
        spec,
        rarity: Number(spec[0]),
        isGirl: spec.includes("g"),
        element: spec.includes("e") ? "toto" : "",
    });
    const choose = (specs: string) => chooseRelic(specs.split(" ").map(relic))?.spec;

    it("returns undefined without a relic", () => {
        expect(chooseRelic([])).toBeUndefined();
    });

    it.each([
        ["1 1 1", "1"],
        ["1 2 1", "2"],
        ["2 1 1", "2"],
        ["1 1 4", "4"],
        ["5 3 3", "5"],
        ["1 2 3 4 5", "5"],
        ["1g 1g 1g", "1g"],
        ["1g 1g 2g", "2g"],
        ["5g 4g 4g", "5g"],
        ["1 1g 2", "2"],
        ["1 5g 5g", "1"],
        ["5g 2 5g", "2"],
        ["1ge 2ge 1ge", "2ge"],
        ["1ge 1ge 5ge", "5ge"],
        ["1 1ge 1g", "1"],
        ["2 1ge 1g", "2"],
        ["2 2g 2ge", "2"],
        ["2g 2g 2ge", "2ge"],
        ["2ge 2g 2g", "2ge"],
        ["5g 1ge", "1ge"],
    ])("of %s takes %s", (specs, chosen) => {
        expect(choose(specs)).toBe(chosen);
    });

    it("takes the first of the rarest", () => {
        const relics = [relic("1"), relic("3"), relic("3")];
        expect(chooseRelic(relics)).toBe(relics[1]);
    });
});
