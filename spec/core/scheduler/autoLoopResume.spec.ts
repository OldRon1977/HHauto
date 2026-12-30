import { kickAutoLoop, setAutoLoopKick } from "../../../src/core/scheduler/autoLoopKick";
import { resumeAutoLoop, resumeIdleAutoLoop } from "../../../src/core/scheduler/autoLoopResume";

const SWITCH_KEY = "HHAuto_Temp_autoLoop";
const INTERVAL_KEY = "HHAuto_Temp_autoLoopTimeMili";

describe("resumeAutoLoop", () => {
    const loop = jest.fn();

    beforeEach(() => {
        jest.useFakeTimers();
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem(SWITCH_KEY, "false");
        loop.mockClear();
        setAutoLoopKick(loop);
    });

    afterEach(() => {
        setAutoLoopKick(() => {});
        jest.useRealTimers();
        localStorage.clear();
        sessionStorage.clear();
    });

    it("switches the loop on at once and runs it once, one interval later", () => {
        localStorage.setItem(INTERVAL_KEY, "1234");

        resumeAutoLoop();

        expect(sessionStorage.getItem(SWITCH_KEY)).toBe("true");
        jest.advanceTimersByTime(1233);
        expect(loop).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(loop).toHaveBeenCalledTimes(1);
        jest.advanceTimersByTime(10_000);
        expect(loop).toHaveBeenCalledTimes(1);
    });

    it("does not wait for the default when no interval is stored", () => {
        resumeAutoLoop();

        jest.advanceTimersByTime(1);
        expect(loop).toHaveBeenCalledTimes(1);
    });

    describe("for an idle loop only", () => {
        beforeEach(async () => {
            localStorage.setItem(INTERVAL_KEY, "1000");
            // The ticks the cases above ran are over once their promises are.
            await jest.advanceTimersByTimeAsync(0);
        });

        it("starts one that has no tick left", async () => {
            resumeIdleAutoLoop();

            expect(sessionStorage.getItem(SWITCH_KEY)).toBe("true");
            await jest.advanceTimersByTimeAsync(5000);
            expect(loop).toHaveBeenCalledTimes(1);
        });

        it("only switches on while a tick is scheduled", async () => {
            kickAutoLoop(500);
            resumeIdleAutoLoop();

            expect(sessionStorage.getItem(SWITCH_KEY)).toBe("true");
            await jest.advanceTimersByTimeAsync(5000);
            expect(loop).toHaveBeenCalledTimes(1);
        });

        it("only switches on while a tick is at work, and starts one after it", async () => {
            loop.mockImplementationOnce(() => new Promise<void>((resolve) => { setTimeout(resolve, 3000); }));
            kickAutoLoop(500);
            await jest.advanceTimersByTimeAsync(1000);
            resumeIdleAutoLoop();
            await jest.advanceTimersByTimeAsync(5000);
            expect(loop).toHaveBeenCalledTimes(1);

            resumeIdleAutoLoop();
            await jest.advanceTimersByTimeAsync(1000);
            expect(loop).toHaveBeenCalledTimes(2);
        });
    });
});
