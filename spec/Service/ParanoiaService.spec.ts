import { ParanoiaService } from '../../src/Service/ParanoiaService';
import * as PageNavigationService from '../../src/game/PageNavigationService';
import { MockHelper } from '../testHelpers/MockHelpers';
import { storeSpendingPlan } from '../testHelpers/SpendingPlan';

const PLAN_KEY = "HHAuto_Temp_paranoiaSpendings";

describe("ParanoiaService", function () {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    describe("clearParanoiaSpendings", function () {
        it("should forget the next switch and the markers along with the plan", function () {
            // The markers are per spend-down window, not permanent: a module
            // blocked in one period has to be asked again in the next. Nothing
            // else resets them, so this clear is the whole lifetime.
            storeSpendingPlan({ quest: 10 });
            sessionStorage.setItem("HHAuto_Temp_NextSwitch", String(Date.now() + 1000));
            sessionStorage.setItem("HHAuto_Temp_paranoiaQuestBlocked", "true");
            sessionStorage.setItem("HHAuto_Temp_paranoiaLeagueBlocked", "true");

            ParanoiaService.clearParanoiaSpendings();

            expect(sessionStorage.getItem(PLAN_KEY)).toBeNull();
            expect(sessionStorage.getItem("HHAuto_Temp_NextSwitch")).toBeNull();
            expect(sessionStorage.getItem("HHAuto_Temp_paranoiaQuestBlocked")).toBeNull();
            expect(sessionStorage.getItem("HHAuto_Temp_paranoiaLeagueBlocked")).toBeNull();
        });
    });

    describe("flipParanoia at the end of a burst", function () {
        let gotoPage: jest.SpyInstance;

        beforeEach(() => {
            MockHelper.mockDomain();
            MockHelper.mockGameGlobals({
                heroLevel: 500,
                settings: {
                    master: "true",
                    paranoia: "true",
                    paranoiaSpendsBefore: "true",
                    paranoiaSettings: "140-320/Sleep:28800-30400/24:Sleep",
                },
            });
            sessionStorage.setItem("HHAuto_Temp_burst", "true");
            ParanoiaService.countParanoiaLoop = 0;
            gotoPage = jest.spyOn(PageNavigationService, "gotoPage").mockReturnValue(true);
        });

        afterEach(() => gotoPage.mockRestore());

        it("plans the spending first when there is no plan", function () {
            ParanoiaService.flipParanoia();
            // Every feature is off, so nothing is planned.
            expect(sessionStorage.getItem(PLAN_KEY)).toBe('{"dataType":"Map","value":[]}');
            expect(sessionStorage.getItem("HHAuto_Temp_NextSwitch")).not.toBeNull();
            expect(sessionStorage.getItem("HHAuto_Temp_burst")).toBe("true");
            expect(gotoPage).not.toHaveBeenCalled();
        });

        it("waits while there is something left to spend", function () {
            storeSpendingPlan({ fight: 3 });
            ParanoiaService.flipParanoia();
            expect(sessionStorage.getItem("HHAuto_Temp_burst")).toBe("true");
            expect(sessionStorage.getItem(PLAN_KEY)).not.toBeNull();
            expect(gotoPage).not.toHaveBeenCalled();
        });

        it("goes to rest once the last planned energy is blocked", function () {
            storeSpendingPlan({ challenge: 2 });
            sessionStorage.setItem("HHAuto_Temp_paranoiaLeagueBlocked", "true");
            ParanoiaService.flipParanoia();
            expect(sessionStorage.getItem("HHAuto_Temp_burst")).toBe("false");
            expect(sessionStorage.getItem(PLAN_KEY)).toBeNull();
            expect(gotoPage).toHaveBeenCalledTimes(1);
        });
    });
});
