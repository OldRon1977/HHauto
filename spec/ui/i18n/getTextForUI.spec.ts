import { HHAuto_ToolTips } from "../../../src/ui/i18n/empty";
import { getTextForUI } from "../../../src/ui/i18n/getTextForUI";

describe("getTextForUI", () => {
    beforeEach(() => {
        HHAuto_ToolTips.en.probe = { version: "8.10.0", elementText: "Fight", tooltip: "Starts a fight" };
    });

    afterEach(() => {
        delete HHAuto_ToolTips.en.probe;
        delete HHAuto_ToolTips.de.probe;
        document.documentElement.lang = "";
    });

    it.each([
        ["as old as the English text", "8.10.0", "Kampf"],
        ["newer", "8.11.0", "Kampf"],
        // 8.9 comes before 8.10, although "8.9.0" is the greater string.
        ["older", "8.9.0", "Fight"],
    ])("shows the right text for a translation that is %s", (_age, version, shown) => {
        document.documentElement.lang = "de_DE";
        HHAuto_ToolTips.de.probe = { version, elementText: "Kampf" };

        expect(getTextForUI("probe", "elementText")).toBe(shown);
    });

    it("shows the English text where the translation has none", () => {
        document.documentElement.lang = "de_DE";
        HHAuto_ToolTips.de.probe = { version: "8.10.0", elementText: "Kampf" };

        expect(getTextForUI("probe", "tooltip")).toBe("Starts a fight");
    });

    it("names the text that is in no language", () => {
        document.documentElement.lang = "de_DE";

        expect(getTextForUI("noSuchText", "elementText")).toBe("de/noSuchText/elementText not found.");
    });
});
