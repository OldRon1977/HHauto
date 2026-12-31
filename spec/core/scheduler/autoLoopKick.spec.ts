import { kickAutoLoop, setAutoLoopKick } from "../../../src/core/scheduler/autoLoopKick";

/**
 * The seam that keeps seven modules out of the import cycles: they used to
 * `import { autoLoop }` just to restart the loop after an action, and those
 * seven edges were the difference between 84 and 52 baseline cycles
 * (ADR-008 / ARCH-001).
 *
 * Two properties are worth holding: an unwired seam must not throw, and the
 * reference must be read when the timer fires rather than when it is
 * scheduled -- a kick scheduled during boot would otherwise run the noop
 * forever.
 */
describe("autoLoopKick", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        setAutoLoopKick(() => {});
    });

    afterEach(() => {
        jest.useRealTimers();
        setAutoLoopKick(() => {});
    });

    it("runs the wired loop after the delay the caller asked for", () => {
        const loop = jest.fn();
        setAutoLoopKick(loop);

        kickAutoLoop(1500);

        jest.advanceTimersByTime(1499);
        expect(loop).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(loop).toHaveBeenCalledTimes(1);
    });

    it("does not throw while nothing is wired", () => {
        kickAutoLoop(10);

        expect(() => jest.advanceTimersByTime(10)).not.toThrow();
    });

    it("uses the reference wired after the kick was scheduled", () => {
        // The boot path wires the seam once; a module that kicked before that
        // must still reach the real loop, not the noop it was scheduled with.
        const loop = jest.fn();

        kickAutoLoop(1000);
        setAutoLoopKick(loop);
        jest.advanceTimersByTime(1000);

        expect(loop).toHaveBeenCalledTimes(1);
    });

    it("has one tick scheduled at most", async () => {
        const loop = jest.fn();
        setAutoLoopKick(loop);

        kickAutoLoop(100);
        kickAutoLoop(300);
        await jest.advanceTimersByTimeAsync(1000);
        expect(loop).toHaveBeenCalledTimes(1);

        kickAutoLoop(100);
        await jest.advanceTimersByTimeAsync(1000);
        expect(loop).toHaveBeenCalledTimes(2);
    });

    it("stays one chain when an action inside a tick kicks the loop as well", async () => {
        // As equipBooster does: the block waits for it, and the tick then
        // schedules the next one itself.
        let ticks = 0;
        setAutoLoopKick(() => {
            ticks++;
            if (ticks === 1) kickAutoLoop(500);
            if (ticks < 50) kickAutoLoop(1000);
        });

        kickAutoLoop(0);
        // At 0, 500, 1500, 2500 ... 9500.
        await jest.advanceTimersByTimeAsync(10_000);

        expect(ticks).toBe(11);
    });
});
