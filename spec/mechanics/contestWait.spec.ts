import { setTimer, setTimers } from "../../src/core/timers/timers";
import { canCollectCompetitionActive, getContestSafeTime } from "../../src/mechanics/contestWait";

const WAIT = 'HHAuto_Setting_waitforContest';
const SAFE_SECONDS = 'HHAuto_Setting_safeSecondsForContest';

describe("contestWait", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2025-06-15T12:00:00.000Z'));
        setTimers({});
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem(WAIT, 'true');
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    describe("getContestSafeTime", () => {
        it.each([
            ['300', 300],
            ['0', 0],
            // The emptied input field: no safety time.
            ['', 0],
            // Unreadable or negative: the default.
            ['abc', 120],
            ['-5', 120],
        ])('reads the stored text "%s" as %d seconds', (stored, seconds) => {
            localStorage.setItem(SAFE_SECONDS, stored);
            expect(getContestSafeTime()).toBe(seconds);
        });

        it("is the default while nothing is stored", () => {
            expect(getContestSafeTime()).toBe(120);
        });

        it("is 0 when the script does not wait for contests", () => {
            localStorage.setItem(WAIT, 'false');
            localStorage.setItem(SAFE_SECONDS, '300');
            expect(getContestSafeTime()).toBe(0);
        });
    });

    describe("canCollectCompetitionActive", () => {
        beforeEach(() => {
            localStorage.setItem(SAFE_SECONDS, '120');
            setTimer('nextContestTime', 3600);
        });

        it("is true until the safety time before the end begins", () => {
            setTimer('contestRemainingTime', 120);
            expect(canCollectCompetitionActive()).toBe(true);
        });

        it("is false inside the safety time", () => {
            setTimer('contestRemainingTime', 119);
            expect(canCollectCompetitionActive()).toBe(false);
        });

        it("is true again once the next contest runs", () => {
            setTimer('contestRemainingTime', 119);
            jest.advanceTimersByTime(3601 * 1000);
            expect(canCollectCompetitionActive()).toBe(true);
        });

        it("is true inside the safety time when the script does not wait", () => {
            localStorage.setItem(WAIT, 'false');
            setTimer('contestRemainingTime', 119);
            expect(canCollectCompetitionActive()).toBe(true);
        });
    });
});
