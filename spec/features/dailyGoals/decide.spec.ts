import { findUnwantedRewardType, isLastChance, selectSupportedGoals } from "../../../src/features/dailyGoals/decide";
import type { KKDailyGoal } from "../../../src/game/types/KKDailyGoal";

/** A goal; unless a test says otherwise it is open and leads to the arena. */
function goal(changes: Partial<KKDailyGoal> = {}): KKDailyGoal {
    return {
        id_daily_goal: 1,
        id_objective: "1",
        objective_name: "objective",
        rarity: "common",
        potions_reward: 10,
        progress_data: { current: 1, max: 5 },
        anchor: "/arena.html",
        ...changes,
    };
}

describe("isLastChance", () => {
    it("holds while the new goals are at most the given time away", () => {
        expect(isLastChance(1, 3600)).toBe(true);
        expect(isLastChance(3600, 3600)).toBe(true);
        expect(isLastChance(3601, 3600)).toBe(false);
    });

    it("does not hold once no time is left", () => {
        expect(isLastChance(0, 3600)).toBe(false);
        expect(isLastChance(-1, 3600)).toBe(false);
    });
});

describe("findUnwantedRewardType", () => {
    it("is null when every reward of the chest is wanted", () => {
        expect(findUnwantedRewardType([{ type: "gift" }, { type: "potion" }], ["gift", "potion"])).toBeNull();
    });

    it("is null for an empty chest", () => {
        expect(findUnwantedRewardType([], [])).toBeNull();
    });

    it("names the first type that is not wanted", () => {
        const rewards = [{ type: "gift" }, { type: "ticket" }, { type: "orbs" }];
        expect(findUnwantedRewardType(rewards, ["gift"])).toBe("ticket");
    });

    it("calls a reward without data undetected", () => {
        expect(findUnwantedRewardType([null], ["gift"])).toBe("undetected");
        expect(findUnwantedRewardType([undefined], ["gift"])).toBe("undetected");
    });

    it("throws on a chest without data", () => {
        expect(() => findUnwantedRewardType(undefined, ["gift"])).toThrow(TypeError);
    });
});

describe("selectSupportedGoals", () => {
    const anchors = ["/arena.html"];

    it("keeps a goal that is open and leads to one of the pages", () => {
        const open = goal({ progress_data: { current: 4, max: 5 } });
        expect(selectSupportedGoals([open], anchors)).toEqual([open]);
    });

    it("drops a goal that is done", () => {
        expect(selectSupportedGoals([goal({ progress_data: { current: 5, max: 5 } })], anchors)).toEqual([]);
        expect(selectSupportedGoals([goal({ progress_data: { current: 6, max: 5 } })], anchors)).toEqual([]);
    });

    it("drops a goal that leads elsewhere", () => {
        expect(selectSupportedGoals([goal({ anchor: "/shop.html" })], anchors)).toEqual([]);
    });

    it("drops empty entries", () => {
        const open = goal();
        expect(selectSupportedGoals([null, open, null], anchors)).toEqual([open]);
    });

    it("keeps the order of the goals", () => {
        const goals = [
            goal({ id_daily_goal: 3, anchor: "/shop.html" }),
            goal({ id_daily_goal: 2 }),
            goal({ id_daily_goal: 1, anchor: "/shop.html" }),
        ];
        expect(selectSupportedGoals(goals, ["/arena.html", "/shop.html"])).toEqual(goals);
    });
});
