import { closeMessagePopup } from "../../src/game/messagePopup";

describe("closeMessagePopup", () => {
    let clicks: number;

    /** Puts the popup on the page the way the selector expects it, open or closed. */
    function showPopup(display: "block" | "none"): void {
        document.body.innerHTML = `<div id="popup_message" style="display: ${display};"><close></close></div>`
            + "<close id=\"other\"></close>";
        clicks = 0;
        $("#popup_message close").on("click", () => { clicks++; });
        $("#other").on("click", () => { clicks += 100; });
    }

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each([
        // forced, tab has the focus, popup, clicks on its cross
        [true, true, "block", 1],
        [true, false, "block", 1],
        [false, true, "block", 1],
        [false, false, "block", 0],
        [true, true, "none", 0],
    ] as const)("forced %s, focus %s, display %s: %i clicks", (isForced, hasFocus, display, expected) => {
        jest.spyOn(document, "hasFocus").mockReturnValue(hasFocus);
        showPopup(display);

        closeMessagePopup(isForced);

        expect(clicks).toBe(expected);
    });

    it("does nothing without the popup", () => {
        jest.spyOn(document, "hasFocus").mockReturnValue(true);
        document.body.innerHTML = "";
        expect(() => closeMessagePopup(true)).not.toThrow();
    });
});
