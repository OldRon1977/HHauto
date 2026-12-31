import {
    chooseCheckDelay,
    chooseMissingBoosters,
    isRefusalStanding,
    longestRemainingSeconds,
    parseSlotPlan,
    USUAL_SLOT_PLAN,
} from "../../../src/features/boosters/decide";

describe("USUAL_SLOT_PLAN", () => {
    it("is two of the first booster, one of the second and one of the fourth", () => {
        expect(USUAL_SLOT_PLAN).toEqual(["B1", "B1", "B2", "B4"]);
    });
});

describe("parseSlotPlan", () => {
    it("reads one to four boosters", () => {
        expect(parseSlotPlan("B3")).toEqual(["B3"]);
        expect(parseSlotPlan("B1;B2;B3;B4")).toEqual(["B1", "B2", "B3", "B4"]);
    });

    it("takes semicolons and commas, also mixed", () => {
        expect(parseSlotPlan("B1,B2,B3")).toEqual(["B1", "B2", "B3"]);
        expect(parseSlotPlan("B1,B2;B3,B4")).toEqual(["B1", "B2", "B3", "B4"]);
    });

    it("ignores spaces and small letters", () => {
        expect(parseSlotPlan(" b1 ; b4 ")).toEqual(["B1", "B4"]);
    });

    it.each(["B1;B1;B1;B1;B1", "", "B0", "B5", "XB1", "B12", "B1;B5", "B5;B1"])("rejects %j", (text) => {
        expect(parseSlotPlan(text)).toBeUndefined();
    });
});

describe("chooseMissingBoosters", () => {
    const plan = ["B1", "B1", "B2", "B4"];

    it("names the whole plan when nothing is on", () => {
        expect(chooseMissingBoosters(plan, [])).toEqual(["B1", "B1", "B2", "B4"]);
    });

    it("counts doubled boosters one by one", () => {
        expect(chooseMissingBoosters(plan, ["B1"])).toEqual(["B1", "B2", "B4"]);
        expect(chooseMissingBoosters(plan, ["B1", "B1"])).toEqual(["B2", "B4"]);
    });

    it("names the one booster for the last free slot", () => {
        expect(chooseMissingBoosters(plan, ["B1", "B1", "B2"])).toEqual(["B4"]);
    });

    it("matches the active boosters in any order", () => {
        expect(chooseMissingBoosters(plan, ["B4", "B2"])).toEqual(["B1", "B1"]);
    });

    it("lets a booster without an identifier fill a slot", () => {
        expect(chooseMissingBoosters(plan, [undefined])).toEqual(["B1", "B1", "B2"]);
    });

    it("lets a booster outside the plan fill a slot", () => {
        expect(chooseMissingBoosters(plan, ["B3", "B3"])).toEqual(["B1", "B1"]);
    });

    it("names nothing when no slot is free", () => {
        expect(chooseMissingBoosters(plan, ["B3", "B3", "B3", "B3"])).toEqual([]);
        expect(chooseMissingBoosters(plan, ["B1", "B1", "B2", "B4"])).toEqual([]);
    });

    it("names nothing when more boosters are on than the plan has slots", () => {
        expect(chooseMissingBoosters(["B1", "B2", "B4"], ["B3", "B3", "B3", "B3"])).toEqual([]);
    });
});

describe("isRefusalStanding", () => {
    it("stands while every recorded booster is still equipped", () => {
        expect(isRefusalStanding("B1,B2", new Set(["B1", "B2"]))).toBe(true);
        expect(isRefusalStanding("B1,B2", new Set(["B1", "B2", "B3"]))).toBe(true);
    });

    it("falls as soon as one recorded booster is gone", () => {
        expect(isRefusalStanding("B1,B2", new Set(["B1", "B3"]))).toBe(false);
        expect(isRefusalStanding("B1,B2", new Set(["B2"]))).toBe(false);
        expect(isRefusalStanding("B1", new Set<string>())).toBe(false);
    });

    it("always stands when nothing was recorded", () => {
        expect(isRefusalStanding("", new Set(["B1"]))).toBe(true);
        expect(isRefusalStanding("", new Set<string>())).toBe(true);
    });
});

describe("longestRemainingSeconds", () => {
    it("counts until the last booster runs out", () => {
        expect(longestRemainingSeconds([1030, 1090, 1060], 1000)).toBe(90);
    });

    it("rounds down", () => {
        expect(longestRemainingSeconds([1010.9], 1000)).toBe(10);
    });

    it("is 0 without a running booster", () => {
        expect(longestRemainingSeconds([], 1000)).toBe(0);
        expect(longestRemainingSeconds([900, 999], 1000)).toBe(0);
    });
});

describe("chooseCheckDelay", () => {
    it("keeps the normal delay without a short one", () => {
        expect(chooseCheckDelay(600, undefined)).toBe(600);
    });

    it("takes the smaller of the two", () => {
        expect(chooseCheckDelay(600, 60)).toBe(60);
        expect(chooseCheckDelay(600, 900)).toBe(600);
        expect(chooseCheckDelay(600, 0)).toBe(0);
    });
});
