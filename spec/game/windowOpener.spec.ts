import { getPageWindowOpener } from "../../src/game/windowOpener";

describe("windowOpener", () => {
    it("is the page's own window, so a replaced open reaches the game's code", () => {
        const original = unsafeWindow.open;
        const replacement = jest.fn(() => null);
        try {
            getPageWindowOpener().open = replacement;

            unsafeWindow.open("https://ad.example/1");

            expect(replacement).toHaveBeenCalledWith("https://ad.example/1");
        } finally {
            unsafeWindow.open = original;
        }
    });
});
