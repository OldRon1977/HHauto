import { chooseMission } from "../../../src/features/missions/decide";

const mission = (name: string, duration: number | string, reward = "xp") =>
    ({ name, data: { duration }, rewards: [{ type: reward }] });

describe("chooseMission", () => {
    it.each([
        ["the shortest", [mission("a", 900), mission("b", 60), mission("c", 300)], false, false, "b"],
        ["the longest", [mission("a", 300), mission("b", 900), mission("c", 60)], false, true, "b"],
        ["the first of equally short ones", [mission("a", 90), mission("b", 60), mission("c", 60)], false, false, "b"],
        ["the first of equally long ones", [mission("a", 60), mission("b", 90), mission("c", 90)], false, true, "b"],
        ["the first of two equally short ones", [mission("a", 60), mission("b", 60)], false, false, "a"],
        ["the longer one by a single second", [mission("a", 60), mission("b", 61)], false, true, "b"],
        ["the first with kobans, although it takes longer",
            [mission("a", 60), mission("b", 900, "koban"), mission("c", 300, "koban")], true, false, "b"],
        ["by duration when none has kobans", [mission("a", 900), mission("b", 60)], true, false, "b"],
        ["by duration when kobans do not come first", [mission("a", 60), mission("b", 900, "koban")], false, false, "a"],
        ["by the number in a duration given as text", [mission("a", "100"), mission("b", "90")], false, false, "b"],
    ])("takes %s", (_case, missions, isKobansFirst, isLongestFirst, expected) => {
        expect(chooseMission(missions, { isKobansFirst, isLongestFirst }).name).toBe(expected);
    });
});
