import { randomPause } from "../../src/core/randomPause";

describe("randomPause", () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    it.each([
        ["the shortest", 0, 400],
        ["a middle", 0.5, 550],
        ["the longest", 0.9999, 700],
    ])("ends after %s pause, not before", async (_name, drawn, expectedMs) => {
        jest.spyOn(Math, "random").mockReturnValue(drawn);
        const onEnd = jest.fn();
        void randomPause(400, 700).then(onEnd);

        await jest.advanceTimersByTimeAsync(expectedMs - 1);
        expect(onEnd).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(1);
        expect(onEnd).toHaveBeenCalledTimes(1);
    });
});
