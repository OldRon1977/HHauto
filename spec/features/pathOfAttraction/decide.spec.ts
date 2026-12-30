import { chooseBooking, chooseReward, isCollectAllDue } from "../../../src/features/pathOfAttraction/decide";

describe("chooseBooking", () => {
    it.each([
        // secondsToEnd, usualDelay, limitBeforeEnd, collect all, booked end, refresh
        [9000, 21600, 3600, false, 9000, 21600],
        [9000, 21600, 3600, true, 9000, 3600],
        [9000, 21600, 43200, true, 9000, 21600],
        [172800, 21600, 3600, true, 172800, 21600],
        // equal to the larger of delay and limit: the delay stays
        [21600, 21600, 3600, true, 21600, 21600],
        [21599, 21600, 3600, true, 21599, 3600],
        // one second left is still a known end
        [1, 21600, 3600, false, 1, 21600],
        // unknown: one hour, looked at again after half of it
        [0, 21600, 3600, false, 3600, 1800],
        [0, 21600, 600, true, 3600, 600],
        [0, 1000, 3600, false, 3600, 1000],
    ])("with %i s to the end, delay %i, limit %i, collect all %s books %i s and %i s",
        (secondsToEnd, usualDelay, limitBeforeEnd, isCollectAllEnabled, booked, refresh) => {
            expect(chooseBooking(secondsToEnd, { usualDelay, limitBeforeEnd, isCollectAllEnabled }))
                .toEqual({ secondsToEnd: booked, secondsToRefresh: refresh });
        });
});

describe("isCollectAllDue", () => {
    it.each([
        [true, 3599, 3600, true],
        [true, 3600, 3600, false],
        [true, 3601, 3600, false],
        [true, 1, 3600, true],
        [true, 0, 3600, false],
        [false, 1, 3600, false],
    ])("switch %s, %i s to the end, limit %i: %s", (isCollectAllEnabled, secondsToEnd, limitBeforeEnd, expected) => {
        expect(isCollectAllDue({ isCollectAllEnabled, secondsToEnd, limitBeforeEnd })).toBe(expected);
    });
});

describe("chooseReward", () => {
    const orbs = (tier: number) => ({ tier, type: "orbs" });
    const gems = (tier: number) => ({ tier, type: "gems" });
    const any = () => true;

    it.each([
        { what: "the free half before the pass half of one tier", free: [orbs(1)], paid: [gems(1)], tiers: 3, expected: orbs(1) },
        { what: "the pass half of a lower tier before the free half", free: [orbs(2)], paid: [gems(1)], tiers: 3, expected: gems(1) },
        { what: "the lowest tier whatever the order", free: [orbs(3), orbs(2)], paid: [], tiers: 3, expected: orbs(2) },
        { what: "the last of a double tier", free: [orbs(1), gems(1)], paid: [], tiers: 3, expected: gems(1) },
        { what: "the last tier", free: [orbs(3)], paid: [], tiers: 3, expected: orbs(3) },
        { what: "nothing above the number of tiers", free: [orbs(4)], paid: [gems(4)], tiers: 3, expected: undefined },
        { what: "nothing from tier 0", free: [orbs(0)], paid: [], tiers: 3, expected: undefined },
        { what: "nothing without rewards", free: [], paid: [], tiers: 3, expected: undefined },
    ])("takes $what", ({ free, paid, tiers, expected }) => {
        expect(chooseReward(free, paid, tiers, any)).toEqual(expected);
    });

    it("takes the first wanted reward", () => {
        expect(chooseReward([orbs(1), orbs(3)], [gems(2)], 3, ({ type }) => type === "gems")).toEqual(gems(2));
        expect(chooseReward([orbs(1)], [], 3, ({ type }) => type === "gems")).toBeUndefined();
    });
});
