import { collectAllDelay, getLimitTimeBeforeEnd } from "../../src/mechanics/collectAllWindow";

const HOURS = 'HHAuto_Setting_collectAllTimer';
const HOUR = 3600;
const SIX_HOURS = 6 * HOUR;

describe("collectAllWindow", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    describe("getLimitTimeBeforeEnd", () => {
        it.each([
            ['1', 3600],
            ['12', 43200],
            ['99', 356400],
            // The emptied input field: the window never opens.
            ['', 0],
        ])('reads the stored text "%s" as %d seconds', (stored, seconds) => {
            localStorage.setItem(HOURS, stored);
            expect(getLimitTimeBeforeEnd()).toBe(seconds);
        });

        it("is 12 hours while nothing is stored", () => {
            expect(getLimitTimeBeforeEnd()).toBe(43200);
        });

        it("never opens the window on an unreadable text", () => {
            localStorage.setItem(HOURS, 'abc');
            expect(1 < getLimitTimeBeforeEnd()).toBe(false);
        });
    });

    describe("collectAllDelay with a window of 12 hours", () => {
        // The random part is 60 to 180 s before the window, 10 to 15 min before the end.
        const range = (delay: number, secondsToEnd: number) => {
            const random = jest.spyOn(Math, 'random');
            random.mockReturnValue(0);
            const low = collectAllDelay(delay, secondsToEnd);
            random.mockReturnValue(0.999999);
            const high = collectAllDelay(delay, secondsToEnd);
            random.mockRestore();
            return [low, high].sort((a, b) => a - b);
        };

        beforeEach(() => {
            localStorage.setItem(HOURS, '12');
        });

        it("keeps the delay on an unknown end", () => {
            expect(range(SIX_HOURS, 0)).toEqual([21600, 21600]);
        });

        it("keeps the delay while the window opens later than that", () => {
            expect(range(SIX_HOURS, 36 * HOUR)).toEqual([21600, 21600]);
        });

        it("looks again 1 to 3 minutes after the window opens", () => {
            // 14 h to the end, so it opens in 2 h = 7200 s.
            expect(range(SIX_HOURS, 14 * HOUR)).toEqual([7260, 7380]);
        });

        it("looks a last time 10 to 15 minutes before the end", () => {
            // 3 h = 10800 s to the end.
            expect(range(SIX_HOURS, 3 * HOUR)).toEqual([9900, 10200]);
        });

        it("keeps the delay in the last 20 minutes", () => {
            expect(range(SIX_HOURS, 1200)).toEqual([21600, 21600]);
            expect(range(SIX_HOURS, 1201)).toEqual([301, 601]);
        });
    });
});
