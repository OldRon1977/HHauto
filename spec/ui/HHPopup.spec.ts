import { displayHHPopUp, fillHHPopUp, isDisplayedHHPopUp, maskHHPopUp } from "../../src/ui/HHPopup";

const readTitle = () => document.getElementById("HHAutoPopupGlobalTitle")?.innerHTML;
const readContent = () => document.getElementById("HHAutoPopupGlobalContent")?.innerHTML;

describe("the script's popup", () => {
    beforeEach(() => {
        document.body.innerHTML = '<div id="page"></div>';
    });

    it("is not there before its first use", () => {
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(displayHHPopUp()).toBe(false);
        maskHHPopUp();
        expect(document.getElementById("HHAutoPopupGlobal")).toBeNull();
    });

    it("shows title and content, and names its class while it is open", () => {
        fillHHPopUp("loadConfig", "Load config", "<p>Pick a file</p>");

        expect(isDisplayedHHPopUp()).toBe("loadConfig");
        expect(readTitle()).toBe("Load config");
        expect(readContent()).toBe("<p>Pick a file</p>");
    });

    it("uses the same popup again for the next content, also after it was closed", () => {
        fillHHPopUp("first", "First", "1");
        maskHHPopUp();
        fillHHPopUp("second", "Second", "2");

        expect(document.querySelectorAll("#HHAutoPopupGlobal")).toHaveLength(1);
        expect(isDisplayedHHPopUp()).toBe("second");
        expect(readTitle()).toBe("Second");
        expect(readContent()).toBe("2");
    });

    it("closes on its cross and keeps the content for the next time", () => {
        fillHHPopUp("menu", "Menu", "text");
        $("#HHAutoPopupGlobalClose").trigger("click");
        expect(isDisplayedHHPopUp()).toBe(false);

        displayHHPopUp();
        expect(isDisplayedHHPopUp()).toBe("menu");
        expect(readContent()).toBe("text");
    });

    it("closes on Escape and on no other key", () => {
        fillHHPopUp("menu", "Menu", "text");
        document.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" }));
        expect(isDisplayedHHPopUp()).toBe("menu");

        document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
        expect(isDisplayedHHPopUp()).toBe(false);
    });
});
