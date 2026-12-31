import { afterPageDrawn } from "../../src/mechanics/afterPageDrawn";

describe("afterPageDrawn", () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("gives the page half a second", () => {
        const run = jest.fn();
        afterPageDrawn(run);
        jest.advanceTimersByTime(499);
        expect(run).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("gives it the time the caller names", () => {
        const run = jest.fn();
        afterPageDrawn(run, 200);
        jest.advanceTimersByTime(199);
        expect(run).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(run).toHaveBeenCalledTimes(1);
    });
});
