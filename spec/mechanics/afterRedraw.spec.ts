import { afterRedraw } from "../../src/mechanics/afterRedraw";

describe("afterRedraw", () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it("runs once, after the time the caller names", () => {
        jest.useFakeTimers();
        const run = jest.fn();
        afterRedraw(run, 200);
        jest.advanceTimersByTime(199);
        expect(run).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1000);
        expect(run).toHaveBeenCalledTimes(1);
    });
});
