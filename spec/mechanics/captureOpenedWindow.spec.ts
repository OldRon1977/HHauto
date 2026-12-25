import { WindowOpener } from "../../src/game/windowOpener";
import { captureOpenedWindow } from "../../src/mechanics/captureOpenedWindow";

describe("captureOpenedWindow (window.open wrapper)", () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    it("captures the handle the wrapped open returns and restores the original", async () => {
        const fakeWin = {} as Window;
        const originalOpen = jest.fn(() => fakeWin);
        const opener: WindowOpener = { open: originalOpen as unknown as WindowOpener["open"] };

        const handle = await captureOpenedWindow(opener, () => { opener.open("http://ad.example"); });

        expect(handle).toBe(fakeWin);
        expect(originalOpen).toHaveBeenCalledWith("http://ad.example");
        // Restored: the property is the exact original function again.
        expect(opener.open).toBe(originalOpen);
    });

    it("captures a handle from an open that happens AFTER the click returns", async () => {
        // The game's redirect fires a tracking request first and opens the ad
        // tab asynchronously; the wrapper must stay armed past the click.
        const fakeWin = {} as Window;
        const originalOpen = jest.fn(() => fakeWin);
        const opener: WindowOpener = { open: originalOpen as unknown as WindowOpener["open"] };

        const captured = captureOpenedWindow(opener, () => {
            setTimeout(() => { opener.open("http://ad.example"); }, 500);
        }, 3000, 50);
        await jest.advanceTimersByTimeAsync(499);
        expect(opener.open).not.toBe(originalOpen);
        await jest.advanceTimersByTimeAsync(51);

        expect(await captured).toBe(fakeWin);
        expect(opener.open).toBe(originalOpen);
    });

    it("returns null when nothing opens within the timeout (popup blocker)", async () => {
        const originalOpen = jest.fn(() => null);
        const opener: WindowOpener = { open: originalOpen as unknown as WindowOpener["open"] };

        const captured = captureOpenedWindow(opener, () => { /* no open call */ }, 200, 50);
        await jest.advanceTimersByTimeAsync(200);

        expect(await captured).toBeNull();
        expect(opener.open).toBe(originalOpen);
    });

    it("restores the original open even when the click throws", async () => {
        const originalOpen = jest.fn(() => ({} as Window));
        const opener: WindowOpener = { open: originalOpen as unknown as WindowOpener["open"] };
        await expect(captureOpenedWindow(opener, () => { throw new Error("boom"); })).rejects.toThrow("boom");
        expect(opener.open).toBe(originalOpen);
    });
});
