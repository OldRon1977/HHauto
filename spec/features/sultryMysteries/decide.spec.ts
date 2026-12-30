import {
    calculateOpeningOrder,
    calculateProgress,
    chooseNextAction,
    chooseSecondsToEnd,
    isFirstWaveSquare,
    isGoalReached,
} from "../../../src/features/sultryMysteries/decide";
import type { GridSquare, RewardsList } from "../../../src/game/sultryMysteriesPage";

/**
 * Pure-function tests for chooseSecondsToEnd.
 *
 * Regression guard: on the grid tab (default view of /event.html) the
 * shop-timer DOM selector matches nothing, so the event parser used
 * to compute seconds_before_end from an unparsed empty reading -- making
 * the event look already expired. The fix prefers
 * sm_event_data.seconds_until_event_end (available regardless of tab),
 * falls back to the DOM-derived value, and only falls back to the
 * caller-supplied default when neither source is usable.
 */
describe("chooseSecondsToEnd", () => {
    it("prefers the sm_event_data value when present", () => {
        expect(chooseSecondsToEnd("319404", null, 3600)).toBe(319404);
        expect(chooseSecondsToEnd("319404", 42, 3600)).toBe(319404);
    });

    it("accepts a numeric sm_event_data value, not just a numeric string", () => {
        expect(chooseSecondsToEnd(120, null, 3600)).toBe(120);
    });

    it("accepts an sm_event_data value of 0 (event ending right now is a real reading)", () => {
        expect(chooseSecondsToEnd("0", null, 3600)).toBe(0);
    });

    it("falls back to the DOM-derived value when the HH var is missing", () => {
        expect(chooseSecondsToEnd(null, 987, 3600)).toBe(987);
        expect(chooseSecondsToEnd(undefined, 987, 3600)).toBe(987);
    });

    it("falls back to the DOM-derived value when the HH var is unparsable", () => {
        expect(chooseSecondsToEnd("not-a-number", 987, 3600)).toBe(987);
    });

    it("falls back to the default when neither source is usable (grid tab, no HH var)", () => {
        expect(chooseSecondsToEnd(null, null, 3600)).toBe(3600);
        expect(chooseSecondsToEnd(undefined, null, 3600)).toBe(3600);
    });

    it("never derives a value from a negative DOM reading", () => {
        expect(chooseSecondsToEnd(null, -1, 3600)).toBe(3600);
    });

    it("accepts a DOM reading of 0, but not an infinite one", () => {
        expect(chooseSecondsToEnd(null, 0, 3600)).toBe(0);
        expect(chooseSecondsToEnd(null, Infinity, 3600)).toBe(3600);
    });
});

/**
 * Grid automation ("Auto-Mystery").
 *
 * The reward composition below mirrors a real grid read off the live event
 * page (sm_event_data.event_data.rewards_list): 30 squares holding 2
 * progressions, 1 hard_currency, 8 gems, 3 energy_fight, 3 energy_kiss,
 * 2 orbs, 6 item and 5 sultry_coins.
 */
const LIVE_REWARD_TYPES = [
    "progressions", "progressions", "hard_currency",
    "gems", "gems", "gems", "gems", "gems", "gems", "gems", "gems",
    "energy_fight", "energy_fight", "energy_fight",
    "energy_kiss", "energy_kiss", "energy_kiss",
    "orbs", "orbs",
    "item", "item", "item", "item", "item", "item",
    "sultry_coins", "sultry_coins", "sultry_coins", "sultry_coins", "sultry_coins",
];

function makeRewardsList(types: string[] = LIVE_REWARD_TYPES): RewardsList {
    const list: RewardsList = {};
    types.forEach((type, index) => {
        list[String(index + 1)] = { rewards: [{ type }] };
    });
    return list;
}

/**
 * A grid where square N hides reward index N, with `opened` already
 * revealed. Locked squares carry reward_index 0, exactly as the game
 * serialises them.
 */
function makeGrid(opened: number[] = []): GridSquare[] {
    const grid: GridSquare[] = [];
    for (let idSquare = 1; idSquare <= 30; idSquare++) {
        const isOpened = opened.includes(idSquare);
        grid.push({ id_square: idSquare, is_opened: isOpened, reward_index: isOpened ? idSquare : 0 });
    }
    return grid;
}

const FIRST_WAVE = [1, 3, 5, 8, 10, 12, 13, 15, 17, 20, 22, 24, 25, 27, 29];
const SECOND_WAVE = [2, 4, 6, 7, 9, 11, 14, 16, 18, 19, 21, 23, 26, 28, 30];

describe("isFirstWaveSquare", () => {
    it("marks the checkerboard the user plays by hand", () => {
        expect(FIRST_WAVE.every((id) => isFirstWaveSquare(id))).toBe(true);
        expect(SECOND_WAVE.some((id) => isFirstWaveSquare(id))).toBe(false);
    });

    it("covers exactly half of the 30 squares, i.e. the refresh threshold", () => {
        const wave = [];
        for (let id = 1; id <= 30; id++) if (isFirstWaveSquare(id)) wave.push(id);
        expect(wave.length).toBe(15);
    });

    it("follows the column count it is given", () => {
        expect(isFirstWaveSquare(5, 5)).toBe(true);
        expect(isFirstWaveSquare(6, 5)).toBe(false);
        expect(isFirstWaveSquare(7, 5)).toBe(true);
    });
});

describe("calculateOpeningOrder", () => {
    it("opens the checkerboard first, then the rest, each ascending", () => {
        expect(calculateOpeningOrder(makeGrid())).toEqual([...FIRST_WAVE, ...SECOND_WAVE]);
    });

    it("sorts squares that arrive out of order", () => {
        const reversed = makeGrid().reverse();
        const mixed = [...makeGrid().slice(15), ...makeGrid().slice(0, 15)];
        expect(calculateOpeningOrder(reversed)).toEqual([...FIRST_WAVE, ...SECOND_WAVE]);
        expect(calculateOpeningOrder(mixed)).toEqual([...FIRST_WAVE, ...SECOND_WAVE]);
    });

    it("skips squares that are already open", () => {
        const order = calculateOpeningOrder(makeGrid([1, 3, 5]));
        expect(order[0]).toBe(8);
        expect(order).not.toContain(1);
        expect(order.length).toBe(27);
    });

    it("returns nothing for a fully opened grid", () => {
        const all = [];
        for (let id = 1; id <= 30; id++) all.push(id);
        expect(calculateOpeningOrder(makeGrid(all))).toEqual([]);
    });
});

describe("calculateProgress", () => {
    it("counts totals from the live rewards list, not from fixed numbers", () => {
        const progress = calculateProgress(makeRewardsList(), makeGrid([26, 27]), ["sultry_coins", "hard_currency"]);
        expect(progress).toEqual([
            { type: "sultry_coins", total: 5, found: 2 },
            { type: "hard_currency", total: 1, found: 0 },
        ]);
    });

    it("ignores the reward_index sentinel of locked squares", () => {
        // Locked squares carry reward_index 0; rewards_list keys start at 1,
        // so nothing may ever be counted as found because of them.
        const progress = calculateProgress(makeRewardsList(), makeGrid([]), ["progressions"]);
        expect(progress).toEqual([{ type: "progressions", total: 2, found: 0 }]);
    });

    it("counts only open squares as found", () => {
        const grid = makeGrid();
        grid[0].reward_index = 3;
        expect(calculateProgress(makeRewardsList(), grid, ["hard_currency"]))
            .toEqual([{ type: "hard_currency", total: 1, found: 0 }]);
    });
});

describe("isGoalReached", () => {
    it("is complete when every square of every selected type is open", () => {
        expect(isGoalReached(makeRewardsList(), makeGrid([3]), ["hard_currency"])).toBe(true);
        expect(isGoalReached(makeRewardsList(), makeGrid([26, 27, 28, 29]), ["sultry_coins"])).toBe(false);
        expect(isGoalReached(makeRewardsList(), makeGrid([26, 27, 28, 29, 30]), ["sultry_coins"])).toBe(true);
    });

    it("treats an empty selection as complete", () => {
        expect(isGoalReached(makeRewardsList(), makeGrid([]), [])).toBe(true);
    });
});

describe("chooseNextAction", () => {
    const base = { rewardsList: makeRewardsList(), squaresRequiredForRefresh: 15 };

    it("opens the first checkerboard square on a fresh grid", () => {
        expect(chooseNextAction({ ...base, grid: makeGrid(), selectedTypes: [], keys: 15 }))
            .toEqual({ kind: "open", idSquare: 1 });
    });

    it("regenerates as soon as 15 squares are open when nothing is selected", () => {
        expect(chooseNextAction({ ...base, grid: makeGrid(FIRST_WAVE), selectedTypes: [], keys: 5 }))
            .toEqual({ kind: "regenerate" });
    });

    it("keeps opening past 15 squares while a selected reward is still hidden", () => {
        // sultry_coins sit on reward indexes 26-30; the checkerboard reveals
        // 27 and 29 only, so the goal forces the second wave.
        const action = chooseNextAction({ ...base, grid: makeGrid(FIRST_WAVE), selectedTypes: ["sultry_coins"], keys: 5 });
        expect(action).toEqual({ kind: "open", idSquare: 2 });
    });

    it("regenerates once the goal is met, even with no keys left", () => {
        const opened = [...FIRST_WAVE, 26, 28, 30];
        expect(chooseNextAction({ ...base, grid: makeGrid(opened), selectedTypes: ["sultry_coins"], keys: 0 }))
            .toEqual({ kind: "regenerate" });
    });

    it("waits instead of clicking when the keys are gone", () => {
        // Clicking a locked square with zero keys makes the game open its
        // koban purchase popup, so "open" must never be proposed here.
        expect(chooseNextAction({ ...base, grid: makeGrid([1, 3]), selectedTypes: [], keys: 0 }))
            .toEqual({ kind: "wait", reason: "no_keys" });
    });

    it("does not regenerate below the threshold even with the goal met", () => {
        expect(chooseNextAction({ ...base, grid: makeGrid([3]), selectedTypes: ["hard_currency"], keys: 0 }))
            .toEqual({ kind: "wait", reason: "no_keys" });
    });

    it("honours a refresh threshold supplied by the game", () => {
        expect(chooseNextAction({ ...base, squaresRequiredForRefresh: 20, grid: makeGrid(FIRST_WAVE), selectedTypes: [], keys: 0 }))
            .toEqual({ kind: "wait", reason: "no_keys" });
    });

    it("opens with a single key", () => {
        expect(chooseNextAction({ ...base, grid: makeGrid(), selectedTypes: [], keys: 1 }))
            .toEqual({ kind: "open", idSquare: 1 });
    });

    describe("on a fully opened grid with the goal unmet", () => {
        // A 31st sultry_coins reward that no square of the board can reveal.
        const state = {
            ...base,
            rewardsList: makeRewardsList([...LIVE_REWARD_TYPES, "sultry_coins"]),
            grid: makeGrid([...FIRST_WAVE, ...SECOND_WAVE]),
            selectedTypes: ["sultry_coins"],
        };

        it("regenerates above the threshold", () => {
            expect(chooseNextAction({ ...state, keys: 0 })).toEqual({ kind: "regenerate" });
        });

        it("waits below the threshold", () => {
            expect(chooseNextAction({ ...state, squaresRequiredForRefresh: 31, keys: 5 }))
                .toEqual({ kind: "wait", reason: "grid_complete" });
        });
    });
});
