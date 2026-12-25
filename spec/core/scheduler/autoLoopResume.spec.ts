import { setAutoLoopKick } from "../../../src/core/scheduler/autoLoopKick";
import { resumeAutoLoop } from "../../../src/core/scheduler/autoLoopResume";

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
});
