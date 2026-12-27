import { isDisplayedHHPopUp } from "../../src/ui/HHPopup";
import { isNewsDue, NEWS_VERSION, showNews } from "../../src/ui/newsPopup";

const SHOWN_KEY = "HHAuto_Temp_featurePopupShown";
const COUNT_KEY = "HHAuto_Temp_featurePopupDismissCount";

const gm = GM as unknown as { info?: unknown };
const runVersion = (version: string) => { gm.info = { script: { version } }; };
// The localStorage of the tests keeps a number as a number.
const readStored = (key: string) => String(localStorage.getItem(key));

describe("the news popup", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
        localStorage.clear();
        sessionStorage.clear();
        jest.spyOn(console, "log").mockImplementation(() => undefined);
        runVersion(NEWS_VERSION);
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete gm.info;
    });

    it("is due only in the version it was written for", () => {
        expect(isNewsDue()).toBe(true);
        runVersion("1.0.0");
        expect(isNewsDue()).toBe(false);
    });

    it("does not come back in this version once it was closed", () => {
        showNews();
        expect(isDisplayedHHPopUp()).toBe("featurePopup");
        $("#featurePopupClose").trigger("click");
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(readStored(SHOWN_KEY)).toBe(NEWS_VERSION);
        expect(isNewsDue()).toBe(false);
    });

    it("comes back three times when the player wants to be reminded", () => {
        for (const left of [3, 2, 1]) {
            expect(isNewsDue()).toBe(true);
            showNews();
            expect($("#featurePopupRemind").text()).toBe(`Remind me later (${left} left)`);
            $("#featurePopupRemind").trigger("click");
            expect(isDisplayedHHPopUp()).toBe(false);
        }
        expect(readStored(COUNT_KEY)).toBe("3");
        expect(isNewsDue()).toBe(false);
    });

    it("offers no reminder when none is left", () => {
        localStorage.setItem(COUNT_KEY, "3");
        showNews();
        expect($("#featurePopupRemind")).toHaveLength(0);
        expect($("#featurePopupClose").text()).toBe("OK");
    });

    it("starts counting anew after the news of an older version", () => {
        localStorage.setItem(SHOWN_KEY, "1.0.0");
        localStorage.setItem(COUNT_KEY, "3");
        expect(isNewsDue()).toBe(true);
        expect(readStored(SHOWN_KEY)).toBe("0");
        expect(readStored(COUNT_KEY)).toBe("0");
    });
});
