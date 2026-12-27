import "../../src/features/bundles/state";
import "../../src/features/contest/state";
import "../../src/features/dailyGoals/state";
import "../../src/features/missions/state";
import "../../src/features/pantheon/state";
import { isDisplayedHHPopUp } from "../../src/ui/HHPopup";
import "../../src/ui/menu/state";
import { isSurveyDue, showSurvey } from "../../src/ui/surveyPopup";
import { MockHelper } from "../testHelpers/MockHelpers";

const SHOWN_KEY = "HHAuto_Temp_surveyShown";
const COUNT_KEY = "HHAuto_Temp_surveyDismissCount";
const HASH_KEY = "HHAuto_Temp_surveyLastHash";
const NOON = new Date(2025, 5, 15, 12).getTime();
const DAY_MS = 24 * 60 * 60 * 1000;

interface FormRequest {
    url: string;
    data: string;
    onload: (response: { status: number }) => void;
    onerror: () => void;
}

const page = window as unknown as Record<string, unknown>;
const gm = GM as unknown as { info?: unknown };
// The localStorage of the tests keeps a number as a number.
const readStored = (key: string) => String(localStorage.getItem(key));
const readText = () => document.getElementById("HHAutoPopupGlobalContent")?.textContent ?? "";

describe("the settings survey", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const saved = { GM_setClipboard: page.GM_setClipboard, GM_xmlhttpRequest: page.GM_xmlhttpRequest };
    let copied: string[];
    let requests: FormRequest[];

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOON);
        document.body.innerHTML = "";
        gm.info = { script: { version: "0.0.0-test" } };
        MockHelper.mockDomain("www.hentaiheroes.com");
        localStorage.clear();
        sessionStorage.clear();
        jest.spyOn(console, "log").mockImplementation(() => undefined);
        copied = [];
        requests = [];
        page.GM_setClipboard = (text: string) => { copied.push(text); };
        page.GM_xmlhttpRequest = (request: FormRequest) => { requests.push(request); };
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        Object.assign(page, saved);
        delete gm.info;
        restoreLocation();
    });

    /** What a player gets who copies the answers. */
    function copyAnswers(): string[] {
        showSurvey();
        $("#surveyCopy").trigger("click");
        return copied[copied.length - 1].split("\n");
    }

    function share(): FormRequest {
        showSurvey();
        $("#surveyShareAnon").trigger("click");
        return requests[requests.length - 1];
    }

    it("does not open on its own while it is switched off", () => {
        expect(isSurveyDue()).toBe(false);
    });

    describe("the answers", () => {
        it("name version, site and day, then the settings, then the block order", () => {
            const lines = copyAnswers();
            expect(lines.slice(0, 5)).toEqual([
                "HHAuto Settings Survey",
                "Version: 0.0.0-test",
                "Site: www.hentaiheroes.com",
                "Date: 2025-06-15",
                "---",
            ]);
            expect(lines[lines.length - 1]).toBe("PipelineOrder: DEFAULT");
        });

        it("are sorted by key, whatever order the settings are declared in", () => {
            const names = copyAnswers().slice(5, -1).map((line) => line.split(":")[0]);
            // Two settings are stored under "Temp_menuOrder" and
            // "Temp_pipelineOrder": last by key, and cut as if they
            // began with "Setting_".
            expect(names.slice(-2)).toEqual(["uOrder", "elineOrder"]);
            const others = names.slice(0, -2);
            expect(others).toEqual([...others].sort());
        });

        it("list settings wherever they are declared", () => {
            localStorage.setItem("HHAuto_Setting_autoContest", "true");
            localStorage.setItem("HHAuto_Setting_compactEndedContests", "false");
            localStorage.setItem("HHAuto_Setting_waitforContest", "true");
            localStorage.setItem("HHAuto_Setting_safeSecondsForContest", "300");
            localStorage.setItem("HHAuto_Setting_autoMission", "true");

            expect(copyAnswers()).toEqual(expect.arrayContaining([
                "autoContest: ON",
                "compactEndedContests: DEFAULT (OFF)",
                "waitforContest: DEFAULT (ON)",
                "safeSecondsForContest: CHANGED",
                "autoMission: ON",
            ]));
        });

        it("hold no temporary value and never a stored text", () => {
            localStorage.setItem("HHAuto_Setting_safeSecondsForContest", "98765");
            const text = copyAnswers().join("\n");
            expect(text).not.toContain("Temp_");
            expect(text).not.toContain("98765");
        });
    });

    it("thanks for copied answers", () => {
        copyAnswers();
        expect(readText()).toContain("Copied!");
    });

    describe("shared with the form", () => {
        it("sends the answers and thanks once they arrived", () => {
            const request = share();
            expect(request.url).toMatch(/^https:\/\/docs\.google\.com\/forms\//);
            expect(decodeURIComponent(request.data)).toMatch(/^entry\.875507092=HHAuto Settings Survey\nVersion: 0\.0\.0-test\n/);
            expect(localStorage.getItem(HASH_KEY)).toBeNull();

            request.onload({ status: 200 });
            expect(readText()).toContain("Thank you!");
        });

        it("sends the same answers only once, whatever the day, and thanks all the same", () => {
            share().onload({ status: 200 });
            jest.setSystemTime(NOON + DAY_MS);
            document.body.innerHTML = "";
            share();
            expect(requests).toHaveLength(1);
            expect(readText()).toContain("Thank you!");
        });

        it("sends again when a setting has changed", () => {
            share().onload({ status: 200 });
            localStorage.setItem("HHAuto_Setting_autoMission", "true");
            share();
            expect(requests).toHaveLength(2);
        });

        it.each([
            { title: "refuses", answer: (request: FormRequest) => request.onload({ status: 500 }) },
            { title: "cannot be reached", answer: (request: FormRequest) => request.onerror() },
        ])("offers to copy instead when the form $title", ({ answer }) => {
            answer(share());
            expect(readText()).toContain("Submission failed");
            expect(localStorage.getItem(HASH_KEY)).toBeNull();
            $("#surveyErrorCopy").trigger("click");
            expect(copied).toHaveLength(1);
            expect(readText()).toContain("Copied!");
        });
    });

    it("counts the reminders and offers none after the third", () => {
        for (const left of [3, 2, 1]) {
            showSurvey();
            expect($("#surveyRemind").text()).toBe(`Remind me later (${left} left)`);
            $("#surveyRemind").trigger("click");
            expect(isDisplayedHHPopUp()).toBe(false);
        }
        expect(readStored(COUNT_KEY)).toBe("3");
        showSurvey();
        expect($("#surveyRemind")).toHaveLength(0);
    });

    it("closes for good on \"Don't ask again\"", () => {
        showSurvey();
        $("#surveyDismiss").trigger("click");
        expect(isDisplayedHHPopUp()).toBe(false);
        // The version the survey is switched on for; "0" while it is off.
        expect(readStored(SHOWN_KEY)).toBe("0");
    });
});
