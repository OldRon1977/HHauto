import { nowMs } from "../../src/core/clock";

describe("nowMs", () => {
    afterEach(() => { jest.useRealTimers(); });

    it("follows the browser's clock", () => {
        jest.useFakeTimers().setSystemTime(new Date("2026-01-02T03:04:05.006Z"));
        // 2026-01-02 is 20455 days after 1970-01-01, 03:04:05.006 is 11045006 ms:
        // 20455 * 86400000 + 11045006
        expect(nowMs()).toBe(1767323045006);
        jest.advanceTimersByTime(1500);
        expect(nowMs()).toBe(1767323046506);
    });
});
