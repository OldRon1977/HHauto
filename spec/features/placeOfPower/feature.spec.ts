import { placeOfPower } from "../../../src/features/placeOfPower/feature";
import { refreshInfoPanel } from "../../../src/app/infoPanel";
import { setTimer } from "../../../src/core/timers/timers";
import { MockHelper } from "../../testHelpers/MockHelpers";

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);

describe("placeOfPower", () => {
    let addStyle: jest.SpyInstance;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2025-06-15T12:00:00.000Z").getTime());
        addStyle = jest.spyOn(globalThis as unknown as { GM_addStyle: () => void }, "GM_addStyle");
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
    });

    it("compacts the list only while the compact view is switched on", () => {
        placeOfPower.addStyles();
        expect(addStyle).not.toHaveBeenCalled();
        setSetting("compactPowerPlace", "true");
        placeOfPower.addStyles();
        expect(addStyle).toHaveBeenCalledTimes(12);
    });

    it("numbers each place once", () => {
        document.body.innerHTML = `<div class="pop_list"><div pop_id="3"></div><div pop_id="7"></div></div>`;
        placeOfPower.onPage();
        placeOfPower.onPage();
        expect($(".HHPopIDs").map((_, label) => $(label).text()).get()).toEqual(["3", "7"]);
    });

    it("shows its status row only while it is switched on", () => {
        MockHelper.mockPage("home", `<div id="pInfo"></div>`);
        setSetting("showInfo", "true");
        setTimer("minPowerPlacesTime", 600);
        const rows = () => {
            refreshInfoPanel();
            return document.getElementById("pInfo")!.textContent;
        };
        expect(rows()).not.toContain("Places of Power");
        setSetting("autoPowerPlaces", "true");
        expect(rows()).toContain("Places of Power");
    });

    it("drops both lists before a rest", () => {
        sessionStorage.setItem("HHAuto_Temp_PopUnableToStart", "1;2;3");
        sessionStorage.setItem("HHAuto_Temp_PopToStart", "[4,5]");
        placeOfPower.beforeRest();
        expect(sessionStorage.getItem("HHAuto_Temp_PopUnableToStart")).toBeNull();
        expect(sessionStorage.getItem("HHAuto_Temp_PopToStart")).toBeNull();
    });
});
