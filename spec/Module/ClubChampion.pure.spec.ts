import {
    NextClubChampionTimerState,
    decideNextClubChampionTime,
} from "../../src/Module/ClubChampion.pure";

/**
 * Pure-function tests for the club-champion timer decision.
 *
 * decideNextClubChampionTime returns a deterministic [min, max] window
 * that the impure adapter in updateClubChampionTimer feeds into
 * randomInterval.
 *
 *   secsToNextTimer === -1   -> no-timer window
 *   secsToNextTimer >  7200  AND autoClubForceStart -> force-start window
 *   else                                            -> normal window
 *
 * All threshold comparisons are strict on purpose; the equality cases
 * below assert that.
 */
describe("decideNextClubChampionTime", () => {
    const buildState = (
        overrides: Partial<NextClubChampionTimerState> = {},
    ): NextClubChampionTimerState => ({
        secsToNextTimer: -1,
        autoClubForceStart: false,
        ...overrides,
    });

    it("returns the no-timer window when no timer was scraped", () => {
        expect(decideNextClubChampionTime(buildState({ secsToNextTimer: -1 }))).toEqual({
            minTime: 15 * 60,
            maxTime: 17 * 60,
            reason: "no-timer",
        });
    });

    it("returns the normal window for short timers regardless of force-start", () => {
        expect(
            decideNextClubChampionTime(
                buildState({ secsToNextTimer: 600, autoClubForceStart: false }),
            ),
        ).toEqual({ minTime: 600, maxTime: 780, reason: "normal" });

        expect(
            decideNextClubChampionTime(
                buildState({ secsToNextTimer: 600, autoClubForceStart: true }),
            ),
        ).toEqual({ minTime: 600, maxTime: 780, reason: "normal" });
    });

    it("treats secsToNextTimer = 7200 as below the force-start threshold (strict >)", () => {
        expect(
            decideNextClubChampionTime(
                buildState({ secsToNextTimer: 7200, autoClubForceStart: true }),
            ),
        ).toEqual({ minTime: 7200, maxTime: 7380, reason: "normal" });
    });

    it("returns the force-start window for secsToNextTimer = 7201 with autoClubForceStart on", () => {
        expect(
            decideNextClubChampionTime(
                buildState({ secsToNextTimer: 7201, autoClubForceStart: true }),
            ),
        ).toEqual({ minTime: 115 * 60, maxTime: 125 * 60, reason: "force-start" });
    });

    it("ignores autoClubForceStart and falls back to the normal window when force-start is off", () => {
        expect(
            decideNextClubChampionTime(
                buildState({ secsToNextTimer: 8000, autoClubForceStart: false }),
            ),
        ).toEqual({ minTime: 8000, maxTime: 8180, reason: "normal" });
    });

    it("returns the normal window for a zero timer (immediate retry slot)", () => {
        expect(
            decideNextClubChampionTime(
                buildState({ secsToNextTimer: 0, autoClubForceStart: false }),
            ),
        ).toEqual({ minTime: 0, maxTime: 180, reason: "normal" });
    });
});
