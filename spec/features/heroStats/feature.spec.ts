import { MockHelper } from "../../testHelpers/MockHelpers";

// Buying stat points at the start of the script.
//
// Hero of the tests unless a test says otherwise: class 3, so stat 3 is the
// main one, at 2541; level 100, so every stat ends at 3000; stats 1 and 2 are
// there already.
//
// A point costs 5 + 2n for reaching n, above 2000 another 2 (n - 2000). The
// point to 2542 costs 6173 and the one to 2543 costs 6177, both measured.

interface Situation {
    heroClass?: number;
    level?: number;
    /** Stats 1, 2 and 3. */
    stats?: [number, number, number];
    money?: number;
    reserve?: string;
    enabled?: string;
}

interface Purchase { action: string; carac: string; nb: number }
type Answer = { success: boolean; currency?: { soft_currency: number }; statsPrices?: { max: number } };

/** An answer after `delayMs`, or null for none at all. */
type Server = { answer: Answer; delayMs?: number } | null;

const CONFIRMED: Server = { answer: { success: true } };
const RICH = 1e12;

// The module remembers the last purchase, so each test loads the feature anew.
function loadPage() {
    jest.resetModules();
    return (require("../../../src/features/heroStats/feature") as typeof import("../../../src/features/heroStats/feature")).heroStats;
}

const heroUpdate = jest.fn();
const readHero = () => unsafeWindow.shared!.Hero!;
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");

function open({ heroClass = 3, level = 100, stats = [3000, 3000, 2541], money = RICH, reserve = "0", enabled = "true" }: Situation,
    server: Server = null) {
    MockHelper.mockGameGlobals({ heroLevel: level, settings: { autoStats: reserve, autoStatsSwitch: enabled } });
    Object.assign(readHero(), {
        infos: { class: heroClass, level, carac1: stats[0], carac2: stats[1], carac3: stats[2] },
        currencies: { soft_currency: money },
        update: heroUpdate,
    });
    const purchases: Purchase[] = [];
    Object.assign(unsafeWindow.shared!, { general: {
        hh_ajax: (params: Purchase, onAnswer: (answer: Answer) => void) => {
            purchases.push({ ...params });
            if (!server) return;
            if (server.delayMs) setTimeout(() => onAnswer(server.answer), server.delayMs);
            else onAnswer(server.answer);
        },
    } });
    return { heroStats: loadPage(), purchases };
}

/** Runs the start and returns what was asked for until the first answer. */
function start(situation: Situation) {
    const { heroStats, purchases } = open(situation);
    heroStats.onActiveStart();
    return purchases;
}

const buys = (stat: number, points: number) => [{ action: "hero_update_stats", carac: `carac${stat}`, nb: points }];

const restoreLocation = MockHelper.snapshotLocation();

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-26T12:00:00Z"));
    jest.spyOn(console, "log").mockImplementation(() => {});
    localStorage.clear();
    sessionStorage.clear();
    heroUpdate.mockClear();
    MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    restoreLocation();
});

describe("The settings", () => {
    it("buys nothing while switched off", () => {
        expect(start({ enabled: "false" })).toEqual([]);
    });

    it.each([
        { reserve: "1000", money: 7173, expected: [] },
        { reserve: "1000", money: 7174, expected: buys(3, 1) },
        // An emptied field keeps nothing back.
        { reserve: "", money: 6174, expected: buys(3, 1) },
        { reserve: "abc", money: RICH, expected: [] },
    ])("keeps '$reserve' of $money", ({ reserve, money, expected }) => {
        expect(start({ reserve, money })).toEqual(expected);
    });
});

describe("The number of points", () => {
    // 60 points: 60 * 6173 + 4 * (0 + ... + 59) = 370380 + 7080 = 377460
    // 30 points: 30 * 6173 + 4 * 435 = 186930
    // 10 points: 10 * 6173 + 4 * 45 = 61910
    it.each([
        { money: 377461, expected: buys(3, 60) },
        { money: 377460, expected: buys(3, 30) },
        { money: 186931, expected: buys(3, 30) },
        { money: 186930, expected: buys(3, 10) },
        { money: 61911, expected: buys(3, 10) },
        { money: 61910, expected: buys(3, 1) },
        { money: 6174, expected: buys(3, 1) },
        { money: 6173, expected: [] },
    ])("is the largest step that leaves some of $money", ({ money, expected }) => {
        expect(start({ money })).toEqual(expected);
    });

    // Points above 4000, 6000 and 8000 cost another 2 each: the point to 9000
    // costs 5 + 18000 + 14000 + 10000 + 6000 + 2000 = 50005.
    it.each([
        { money: 50005, expected: [] },
        { money: 50006, expected: buys(3, 1) },
    ])("follows the price up to high stats, with $money", ({ money, expected }) => {
        expect(start({ level: 500, stats: [15000, 15000, 8999], money })).toEqual(expected);
    });

    it("ends at level * 30, whatever maximum the answer names", () => {
        // At level 10 the game takes 299 -> 300 and refuses the next point.
        const { heroStats, purchases } = open({ level: 10, stats: [300, 300, 250] },
            { answer: { success: true, statsPrices: { max: 875 } } });
        heroStats.onActiveStart();
        jest.advanceTimersByTime(10_000);
        expect(purchases.map(({ nb }) => nb)).toEqual([30, 10, 10]);
        expect(readHero().infos.carac3).toBe(300);
    });
});

describe("The stat", () => {
    it.each<{ heroClass: number; stats: [number, number, number]; stat: number }>([
        { heroClass: 1, stats: [100, 100, 100], stat: 1 },
        { heroClass: 2, stats: [100, 100, 100], stat: 2 },
        { heroClass: 3, stats: [100, 100, 100], stat: 3 },
        { heroClass: 1, stats: [3000, 100, 100], stat: 3 },
        { heroClass: 2, stats: [100, 3000, 100], stat: 1 },
        { heroClass: 3, stats: [100, 100, 3000], stat: 2 },
        { heroClass: 1, stats: [3000, 100, 3000], stat: 2 },
        { heroClass: 2, stats: [3000, 3000, 100], stat: 3 },
        { heroClass: 3, stats: [100, 3000, 3000], stat: 1 },
    ])("is $stat for class $heroClass at $stats", ({ heroClass, stats, stat }) => {
        expect(start({ heroClass, stats })).toEqual(buys(stat, 60));
    });

    // The main stat costs 6173, half of it is 3086.5. The point to 1540 costs
    // 3085, the one to 1541 costs 3087.
    it.each([
        { other: 1539, expected: buys(2, 1) },
        { other: 1540, expected: [] },
    ])("is another one below half the price of the main stat, at $other", ({ other, expected }) => {
        expect(start({ stats: [3000, other, 2541], money: 6173 })).toEqual(expected);
    });

    // The point to 2991 costs 7969, the one to 2996 costs 7989, both too much.
    // Ten points from 340 cost 10 * 5 + 2 * (341 + ... + 350) = 6960, more than
    // half of that; one costs 687.
    it.each([
        { main: 2990, expected: buys(2, 1) },
        { main: 2995, expected: buys(2, 10) },
    ])("may cost more than half when the step no longer fits the main stat at $main", ({ main, expected }) => {
        expect(start({ stats: [3000, 340, main], money: 7000 })).toEqual(expected);
    });
});

describe("After the answer", () => {
    it("goes on 300 to 500 ms after a slow answer, not before (#1915)", () => {
        const { heroStats, purchases } = open({}, { ...CONFIRMED, delayMs: 3000 });
        heroStats.onActiveStart();
        jest.advanceTimersByTime(3299);
        expect(purchases).toHaveLength(1);
        jest.advanceTimersByTime(201);
        expect(purchases).toHaveLength(2);
    });

    it("counts the points itself, because the game leaves its hero as it was", () => {
        const { heroStats } = open({}, CONFIRMED);
        heroStats.onActiveStart();
        expect(readHero().infos.carac3).toBe(2601);
    });

    it("takes the balance from the answer and stops when it is spent", () => {
        const { heroStats, purchases } = open({}, { answer: { success: true, currency: { soft_currency: 4494 } } });
        heroStats.onActiveStart();
        jest.advanceTimersByTime(10_000);
        expect(purchases).toHaveLength(1);
        expect(readHero().currencies.soft_currency).toBe(4494);
        expect(heroUpdate.mock.calls).toEqual([["soft_currency", 4494, false]]);
    });

    it("counts the price down itself when the answer names no balance", () => {
        const { heroStats, purchases } = open({ money: 377461 }, CONFIRMED);
        heroStats.onActiveStart();
        jest.advanceTimersByTime(10_000);
        expect(purchases).toHaveLength(1);
        expect(readHero().currencies.soft_currency).toBe(1);
        expect(heroUpdate).not.toHaveBeenCalled();
    });

    it("stops after a refusal and leaves the hero alone", () => {
        const { heroStats, purchases } = open({}, { answer: { success: false } });
        heroStats.onActiveStart();
        jest.advanceTimersByTime(10_000);
        expect(purchases).toHaveLength(1);
        expect(readHero().infos.carac3).toBe(2541);
        expect(readHero().currencies.soft_currency).toBe(RICH);
    });

    it("finishes a running series although the switch is turned off meanwhile", () => {
        const { heroStats, purchases } = open({}, CONFIRMED);
        heroStats.onActiveStart();
        localStorage.setItem("HHAuto_Setting_autoStatsSwitch", "false");
        jest.advanceTimersByTime(500);
        expect(purchases).toHaveLength(2);
    });
});

describe("A purchase the game never confirmed (#1735)", () => {
    it("is not repeated within 3 s, and the attempt after that is a new one", () => {
        const { heroStats, purchases } = open({});
        heroStats.onActiveStart();
        jest.advanceTimersByTime(2999);
        heroStats.onActiveStart();
        expect(purchases).toHaveLength(1);
        expect(readLog()).toContain("the last buy of carac3 was not confirmed by the game (page=/home.html)");
        heroStats.onActiveStart();
        expect(purchases).toHaveLength(2);
    });

    it("is repeated after 3 s", () => {
        const { heroStats, purchases } = open({});
        heroStats.onActiveStart();
        jest.advanceTimersByTime(3000);
        heroStats.onActiveStart();
        expect(purchases).toHaveLength(2);
    });
});
