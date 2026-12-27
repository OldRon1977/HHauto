import { refreshInfoPanel } from "../../src/app/infoPanel";
import { setTimer } from "../../src/core/timers/timers";
import { createInfoPanel } from "../../src/ui/infoPanel";
import { MockHelper } from "../testHelpers/MockHelpers";

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readSetting = (name: string) => localStorage.getItem(`HHAuto_Setting_${name}`);
const findPanel = () => document.getElementById("pInfo")!;
const readPanel = () => {
    refreshInfoPanel();
    return findPanel().textContent;
};

function showPage(page: string) {
    MockHelper.mockPage(page, `<div id="contains_all"></div><input type="checkbox" id="master">`);
    $("#contains_all").append(createInfoPanel());
}

describe("info panel", () => {
    beforeEach(() => {
        MockHelper.mockDomain("www.hentaiheroes.com");
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockGameGlobals({ heroLevel: 500, settings: { showInfo: "true", master: "true" } });
        unsafeWindow.seasonal_event_active = false;
        unsafeWindow.seasonal_time_remaining = 0;
        unsafeWindow.mega_event_active = false;
        unsafeWindow.mega_event_time_remaining = 0;
        showPage("shop");
    });

    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("says whether the script is switched on", () => {
        expect(readPanel()).toContain("HH auto ++ ON");
        setSetting("master", "false");
        expect(readPanel()).toContain("HH auto ++ OFF");
    });

    it("is hidden while the player does not want it, and comes back", () => {
        setSetting("showInfo", "false");
        refreshInfoPanel();
        expect(findPanel().style.display).toBe("none");

        setSetting("showInfo", "true");
        refreshInfoPanel();
        expect(findPanel().style.display).toBe("block");
    });

    it.each([
        { page: "home", showInfoLeft: "true", className: "left" },
        { page: "home", showInfoLeft: "false", className: "" },
        { page: "shop", showInfoLeft: "true", className: "" },
    ])("on $page with showInfoLeft $showInfoLeft has the class '$className'", ({ page, showInfoLeft, className }) => {
        setSetting("showInfoLeft", showInfoLeft);
        showPage(page);
        refreshInfoPanel();
        expect(findPanel().className).toBe(className);
    });

    it("switches the script off and on with a double-click", () => {
        const master = document.getElementById("master") as HTMLInputElement;
        master.checked = true;

        $(findPanel()).trigger("dblclick");
        expect([master.checked, readSetting("master")]).toEqual([false, "false"]);

        $(findPanel()).trigger("dblclick");
        expect([master.checked, readSetting("master")]).toEqual([true, "true"]);
    });

    it("names a block the watchdog switched off, until the player reactivates it", () => {
        localStorage.setItem("HHAuto_Temp_blockAutoDisabled",
            JSON.stringify({ handleQuest: { reason: "it hung", disabledAt: 1 } }));
        expect(readPanel()).toContain("<ERROR> Quest [reactivate]");
        expect(findPanel().querySelector("li[title]")!.getAttribute("title"))
            .toBe("it hung -- please share a debug logfile to report this.");

        $(findPanel()).find("[data-reactivate-block]").trigger("click");
        expect(readPanel()).not.toContain("<ERROR>");
    });

    it("shows the state of the paranoia mode while that is on", () => {
        sessionStorage.setItem("HHAuto_Temp_pinfo", "Sleep until noon");
        setSetting("paranoia", "false");
        expect(readPanel()).not.toContain("Sleep until noon");

        setSetting("paranoia", "true");
        expect(readPanel()).toContain("Sleep until noon");
    });

    it("has the menu check its fields again", () => {
        document.body.insertAdjacentHTML("beforeend", `<div id="sMenu"><input pattern="[0-9]+" value="abc"></div>`);
        const onInvalid = jest.fn();
        document.querySelector("#sMenu input")!.addEventListener("invalid", onInvalid);
        refreshInfoPanel();
        expect(onInvalid).toHaveBeenCalledTimes(1);
    });

    it("does nothing on a page without the panel", () => {
        document.body.innerHTML = "";
        expect(() => refreshInfoPanel()).not.toThrow();
    });

    it("shows the seasonal row only while the game reports a seasonal event", () => {
        setSetting("autoSeasonalEventCollectAll", "true");
        setTimer("nextSeasonalEventCollectAllTime", 3600);
        expect(readPanel()).not.toContain("Seasonal");

        unsafeWindow.mega_event_active = true;
        expect(readPanel()).toContain("Seasonal");
    });

    it("hides the path of valor row once its end has passed, and keeps it while the end is unknown", () => {
        setSetting("autoPoVCollectAll", "true");
        setTimer("nextPoVCollectAllTime", 3600);
        expect(readPanel()).toContain("PoV rewards");

        setTimer("PoVRemainingTime", -10);
        expect(readPanel()).not.toContain("PoV rewards");

        setTimer("PoVRemainingTime", 3600);
        expect(readPanel()).toContain("PoV rewards");
    });
});
