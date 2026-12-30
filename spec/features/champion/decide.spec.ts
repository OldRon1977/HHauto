import {
    calculateWaitRange,
    canFight,
    Champion,
    ChampionTimerEntry,
    decideNextChampionTime,
    isEventGirlAvailableOnLockedStage,
    judgeEventGirl,
} from "../../../src/features/champion/decide";

/**
 * Pure-function tests for the champion timer scan. What becomes of its result
 * is in feature.spec.ts.
 *
 * Despite its name minTime holds the LARGEST entry below 1800s, not the
 * smallest. minTimeEnded holds the largest known positive timer overall.
 */
describe("decideNextChampionTime", () => {
    const entry = (overrides: Partial<ChampionTimerEntry>): ChampionTimerEntry => ({
        inFilter: true,
        timer: -1,
        started: false,
        ...overrides,
    });

    it("returns the empty result when no champions are eligible", () => {
        expect(decideNextChampionTime([], false)).toEqual({
            minTime: -1,
            minTimeEnded: -1,
        });
    });

    it("ignores entries that are not in the filter", () => {
        const champions = [
            entry({ inFilter: false, timer: 0 }),
            entry({ inFilter: false, timer: 600 }),
            entry({ inFilter: false, timer: -1 }),
        ];
        expect(decideNextChampionTime(champions, true)).toEqual({
            minTime: -1,
            minTimeEnded: -1,
        });
    });

    it("short-circuits to ready when any entry has timer 0", () => {
        const champions = [
            entry({ timer: 600 }),
            entry({ timer: 0 }),
            entry({ timer: 1500 }),
        ];
        expect(decideNextChampionTime(champions, false)).toEqual({
            minTime: 0,
            minTimeEnded: -1,
        });
    });

    it("returns minTime = -1 and minTimeEnded = max timer when every entry is above 1800s", () => {
        const champions = [
            entry({ timer: 1800 }),
            entry({ timer: 2400 }),
            entry({ timer: 5400 }),
        ];
        expect(decideNextChampionTime(champions, false)).toEqual({
            minTime: -1,
            minTimeEnded: 5400,
        });
    });

    it("captures the largest timer below 1800s as minTime", () => {
        // Original wording: largest, not smallest, despite the name.
        const champions = [
            entry({ timer: 300 }),
            entry({ timer: 1500 }),
            entry({ timer: 900 }),
        ];
        expect(decideNextChampionTime(champions, false)).toEqual({
            minTime: 1500,
            minTimeEnded: 1500,
        });
    });

    it("keeps minTimeEnded as the largest positive timer even when one is below 1800s", () => {
        const champions = [
            entry({ timer: 1500 }),
            entry({ timer: 3600 }),
        ];
        expect(decideNextChampionTime(champions, false)).toEqual({
            minTime: 1500,
            minTimeEnded: 3600,
        });
    });

    it("ignores negative timers when force-start is off", () => {
        const champions = [
            entry({ timer: -1, started: false }),
            entry({ timer: 1200, started: true }),
        ];
        expect(decideNextChampionTime(champions, false)).toEqual({
            minTime: 1200,
            minTimeEnded: 1200,
        });
    });

    it("force-starts an unstarted entry when autoChampsForceStart is on", () => {
        const champions = [
            entry({ timer: 1500, started: true }),
            entry({ timer: -1, started: false }),
        ];
        expect(decideNextChampionTime(champions, true)).toEqual({
            minTime: 0,
            minTimeEnded: -1,
        });
    });

    it("does not force-start an already-started but expired entry", () => {
        const champions = [
            entry({ timer: -1, started: true }),
            entry({ timer: 600, started: true }),
        ];
        expect(decideNextChampionTime(champions, true)).toEqual({
            minTime: 600,
            minTimeEnded: 600,
        });
    });

    it("ready short-circuit beats both force-start and large timers later in the list", () => {
        const champions = [
            entry({ timer: 0 }),
            entry({ timer: -1, started: false }),
            entry({ timer: 1200, started: true }),
        ];
        expect(decideNextChampionTime(champions, true)).toEqual({
            minTime: 0,
            minTimeEnded: -1,
        });
    });
});


/**
 * Whether a champion counts as ready for an event girl.
 *
 * Regression guard for issue #1771: a champion who merely appears among the
 * stored event girls, without the girl still being on the first locked stage,
 * must not count as ready. The block refuses the fight, and with the timer at
 * "now" the script goes back and forth between home and the map.
 */
describe("isEventGirlAvailableOnLockedStage", () => {
    it("returns false when the parsed locked stage is null", () => {
        expect(isEventGirlAvailableOnLockedStage(null, [911527332])).toBe(false);
    });

    it("returns false when the stage has no girl_shards", () => {
        expect(isEventGirlAvailableOnLockedStage({ stage: {} }, [911527332])).toBe(false);
        expect(isEventGirlAvailableOnLockedStage({ stage: { girl_shards: [] } }, [911527332])).toBe(false);
    });

    it("returns false when none of the shard girls match the targets (issue #1771 loop case)", () => {
        const parsed = { stage: { girl_shards: [{ id_girl: 123 }, { id_girl: 456 }] } };
        expect(isEventGirlAvailableOnLockedStage(parsed, [911527332])).toBe(false);
    });

    it("returns true when a shard girl matches a target id", () => {
        const parsed = { stage: { girl_shards: [{ id_girl: 123 }, { id_girl: 911527332 }] } };
        expect(isEventGirlAvailableOnLockedStage(parsed, [911527332])).toBe(true);
    });

    it("returns false when there are no target girl ids", () => {
        const parsed = { stage: { girl_shards: [{ id_girl: 911527332 }] } };
        expect(isEventGirlAvailableOnLockedStage(parsed, [])).toBe(false);
    });
});

describe("canFight", () => {
    const champion = (overrides: Partial<Champion>): Champion => ({
        id: 1,
        impression: "",
        inFilter: true,
        timer: -1,
        started: false,
        eventGirl: "none",
        ...overrides,
    });

    it("fights a started champion", () => {
        expect(canFight(champion({ started: true }), false)).toBe(true);
    });

    it("starts a champion for an event girl only while she is available", () => {
        expect(canFight(champion({ eventGirl: "available" }), false)).toBe(true);
        expect(canFight(champion({ eventGirl: "gone" }), false)).toBe(false);
        expect(canFight(champion({ eventGirl: "none" }), false)).toBe(false);
    });

    it("starts any champion with force-start", () => {
        expect(canFight(champion({}), true)).toBe(true);
    });

    it("waits until the rest is over", () => {
        expect(canFight(champion({ started: true, timer: 0 }), false)).toBe(true);
        expect(canFight(champion({ started: true, timer: 1 }), false)).toBe(false);
    });

    it("never fights a champion who is not in the filter", () => {
        expect(canFight(champion({ inFilter: false, started: true, eventGirl: "available" }), true)).toBe(false);
    });
});

describe("calculateWaitRange", () => {
    it("looks again at once when a champion is ready", () => {
        expect(calculateWaitRange({ minTime: 0, minTimeEnded: -1 })).toEqual([0, 0.5]);
    });

    it("waits for the short rest, up to 3 minutes longer", () => {
        // 600 + 180.
        expect(calculateWaitRange({ minTime: 600, minTimeEnded: 5400 })).toEqual([600, 780]);
        // 1 + 180.
        expect(calculateWaitRange({ minTime: 1, minTimeEnded: 5400 })).toEqual([1, 181]);
    });

    it("waits about an hour when nobody rests", () => {
        expect(calculateWaitRange({ minTime: -1, minTimeEnded: -1 })).toEqual([3600, 4000]);
    });

    it("waits for the longest rest when there is no short one, up to 3 minutes longer", () => {
        // 5400 + 180.
        expect(calculateWaitRange({ minTime: -1, minTimeEnded: 5400 })).toEqual([5400, 5580]);
    });
});

describe("judgeEventGirl", () => {
    it("says nothing about her without a stage or without girls on it", () => {
        expect(judgeEventGirl(null, [123])).toBe("none");
        expect(judgeEventGirl({ stage: {} }, [123])).toBe("none");
        expect(judgeEventGirl({ stage: { girl_shards: [] } }, [123])).toBe("none");
    });

    it("finds her available when the stage gives her", () => {
        expect(judgeEventGirl({ stage: { girl_shards: [{ id_girl: 123 }] } }, [123])).toBe("available");
    });

    it("finds her gone when the stage gives only other girls", () => {
        expect(judgeEventGirl({ stage: { girl_shards: [{ id_girl: 456 }] } }, [123])).toBe("gone");
    });
});
