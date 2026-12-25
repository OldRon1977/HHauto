import { waitFor } from "../../src/mechanics/waitFor";

describe("waitFor", () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    it("resolves with the value once the probe returns one", async () => {
        const probe = jest.fn<string | null, []>()
            .mockReturnValueOnce(null)
            .mockReturnValueOnce(null)
            .mockReturnValue("ready");

        const waiting = waitFor(probe, 1000, 10);
        await jest.advanceTimersByTimeAsync(20); // two pauses of 10 ms

        expect(await waiting).toBe("ready");
        expect(probe).toHaveBeenCalledTimes(3);
    });

    it("does not pause when the value is there at once", async () => {
        expect(await waitFor(() => 7, 1000)).toBe(7);
        expect(jest.getTimerCount()).toBe(0);
    });

    it("gives up with null after the timeout, having looked once more at its end", async () => {
        const probe = jest.fn(() => false as const);
        const settled = jest.fn();

        void waitFor(probe, 60, 10).then(settled);
        await jest.advanceTimersByTimeAsync(59);
        expect(settled).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1);

        expect(settled).toHaveBeenCalledWith(null);
        expect(probe).toHaveBeenCalledTimes(7); // at 0, 10, ... 60 ms
    });
});
