import { captureLoadingAnimation } from "../../src/game/loadingAnimation";

type Animation = { start?: () => string; stop?: () => string };

describe("loadingAnimation", () => {
    const shared = unsafeWindow.shared as unknown as { animations?: { loadingAnimation?: Animation } };
    const start = () => "start";
    const stop = () => "stop";

    afterEach(() => {
        delete shared.animations;
    });

    it("replaces start and stop with functions that do nothing", () => {
        const animation: Animation = { start, stop };
        shared.animations = { loadingAnimation: animation };

        captureLoadingAnimation().mute();

        expect(animation.start).not.toBe(start);
        expect(animation.stop).not.toBe(stop);
        expect(animation.start!()).toBeUndefined();
        expect(animation.stop!()).toBeUndefined();
    });

    it("puts the captured functions back", () => {
        const animation: Animation = { start, stop };
        shared.animations = { loadingAnimation: animation };
        const captured = captureLoadingAnimation();

        captured.mute();
        captured.restore();

        expect(animation.start).toBe(start);
        expect(animation.stop).toBe(stop);
    });

    it("works on the animation the page has at the time of the call", () => {
        shared.animations = { loadingAnimation: { start, stop } };
        const captured = captureLoadingAnimation();
        const later: Animation = {};
        shared.animations = { loadingAnimation: later };

        captured.mute();
        expect(later.start!()).toBeUndefined();

        captured.restore();
        expect(later.start).toBe(start);
        expect(later.stop).toBe(stop);
    });

    it("restores undefined when there was no animation at capture", () => {
        const captured = captureLoadingAnimation();
        const later: Animation = { start, stop };
        shared.animations = { loadingAnimation: later };

        captured.restore();

        expect(later.start).toBeUndefined();
        expect(later.stop).toBeUndefined();
    });

    it("throws without a loading animation", () => {
        const captured = captureLoadingAnimation();

        expect(() => captured.mute()).toThrow(TypeError);
        expect(() => captured.restore()).toThrow(TypeError);
    });
});
