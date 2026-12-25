import "../../src/features/bundles/state";
import "../../src/features/contest/state";
import "../../src/features/dailyGoals/state";
import "../../src/features/missions/state";
import "../../src/features/pantheon/state";
import { SurveyService } from "../../src/Service/SurveyService";
import { MockHelper } from "../testHelpers/MockHelpers";

describe("SurveyService.buildSettingsExport", () => {
    beforeEach(() => {
        (global as { GM?: unknown }).GM = { info: { script: { version: "0.0.0-test" } } };
        MockHelper.mockDomain("www.hentaiheroes.com");
        localStorage.clear();
        sessionStorage.clear();
    });

    it("lists settings wherever they are declared", () => {
        localStorage.setItem("HHAuto_Setting_autoContest", "true");
        localStorage.setItem("HHAuto_Setting_compactEndedContests", "false");
        localStorage.setItem("HHAuto_Setting_waitforContest", "true");
        localStorage.setItem("HHAuto_Setting_safeSecondsForContest", "300");
        localStorage.setItem("HHAuto_Setting_autoMission", "true");

        const lines = SurveyService.buildSettingsExport().split("\n");

        expect(lines).toEqual(expect.arrayContaining([
            "autoContest: ON",
            "compactEndedContests: DEFAULT (OFF)",
            "waitforContest: DEFAULT (ON)",
            "safeSecondsForContest: CHANGED",
            "autoMission: ON",
        ]));
    });

    it("lists no temporary value and never a stored text", () => {
        localStorage.setItem("HHAuto_Setting_safeSecondsForContest", "98765");
        const text = SurveyService.buildSettingsExport();
        expect(text).not.toContain("Temp_");
        expect(text).not.toContain("98765");
    });
});
