import "../../src/config/HHStoredVars";
import { incrementPantheonDailyGoal, isPantheonDailyGoal, openDailyGoals } from "../../src/mechanics/pantheonDailyGoal";

const goal = (anchor: string, current: number, max: number) => ({ anchor, progress_data: { current, max } });
const PANTHEON = "/pantheon.html";
const CHAMPIONS = "/champions-map.html";

const store = (value: unknown) => sessionStorage.setItem("HHAuto_Temp_dailyGoalsList", JSON.stringify(value));
const stored = () => JSON.parse(sessionStorage.getItem("HHAuto_Temp_dailyGoalsList") ?? "null");

describe("pantheonDailyGoal", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem("HHAuto_Setting_autoDailyGoals", "true");
    });

    it("sees an open pantheon goal, not a finished one or another goal", () => {
        store([goal(PANTHEON, 5, 5), goal(CHAMPIONS, 0, 2)]);
        expect(isPantheonDailyGoal()).toBe(false);
        store([goal(PANTHEON, 4, 5)]);
        expect(isPantheonDailyGoal()).toBe(true);
    });

    it("sees none without a list or while switched off", () => {
        expect(isPantheonDailyGoal()).toBe(false);
        expect(incrementPantheonDailyGoal()).toBe(false);
        store([goal(PANTHEON, 0, 5)]);
        localStorage.setItem("HHAuto_Setting_autoDailyGoals", "false");
        expect(isPantheonDailyGoal()).toBe(false);
        expect(incrementPantheonDailyGoal()).toBe(false);
        expect(stored()).toEqual([goal(PANTHEON, 0, 5)]);
    });

    it("counts a fight for every open pantheon goal", () => {
        store([goal(PANTHEON, 3, 5), goal(PANTHEON, 5, 5), goal(CHAMPIONS, 0, 2), goal(PANTHEON, 0, 1)]);
        expect(incrementPantheonDailyGoal()).toBe(true);
        expect(stored()).toEqual([goal(PANTHEON, 4, 5), goal(PANTHEON, 5, 5), goal(CHAMPIONS, 0, 2), goal(PANTHEON, 1, 1)]);
    });

    it("writes nothing when it only asks", () => {
        const text = `[ {"anchor":"${PANTHEON}","progress_data":{"current":0,"max":5}} ]`;
        sessionStorage.setItem("HHAuto_Temp_dailyGoalsList", text);
        expect(isPantheonDailyGoal()).toBe(true);
        expect(sessionStorage.getItem("HHAuto_Temp_dailyGoalsList")).toBe(text);
    });

    it("reads only a list of goals with a progress", () => {
        for (const value of [null, {}, [null], [5], [{ anchor: PANTHEON }]]) {
            store(value);
            expect(openDailyGoals.read()).toBeUndefined();
        }
        // Another type of a count does not discard the list.
        store([{ anchor: PANTHEON, progress_data: { current: "0", max: "5" } }]);
        expect(openDailyGoals.read()).toHaveLength(1);
    });
});
