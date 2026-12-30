import { chooseStatPurchase, statLimit } from "../../../src/features/heroStats/decide";
import type { StatSituation } from "../../../src/features/heroStats/decide";

/** The purchase; unless a test says otherwise class 1, all stats 100, far from the cap, money to spare. */
function choose(changes: Partial<StatSituation> = {}) {
    return chooseStatPurchase({
        heroClass: 1,
        stats: [100, 100, 100],
        limit: 15000,
        money: 10_000_000,
        reserve: 0,
        ...changes,
    });
}

describe("statLimit", () => {
    it("caps a stat at 30 points per level", () => {
        expect(statLimit(1)).toBe(30);
        expect(statLimit(10)).toBe(300);
        expect(statLimit(500)).toBe(15000);
    });
});

describe("chooseStatPurchase: price", () => {
    /** The price of the single point that raises the main stat to `target`. */
    function pointTo(target: number) {
        return choose({ stats: [target - 1, target, target], limit: target })?.price;
    }

    it("charges each point at the value it reaches, as measured in the game", () => {
        expect(pointTo(2542)).toBe(6173);
        expect(pointTo(2543)).toBe(6177);
    });

    // A point to s costs 5 + 2s, plus 2 for each point of s above each of 2000, 4000, 6000 and 8000.
    it.each([
        [1999, 4003], [2000, 4005], [2001, 4009],
        [3999, 12001], [4000, 12005], [4001, 12011],
        [5999, 23999], [6000, 24005], [6001, 24013],
        [7999, 39997], [8000, 40005], [8001, 40015],
    ])("steepens the curve at every bend: the point to %i costs %i", (target, price) => {
        expect(pointTo(target)).toBe(price);
    });

    it("adds up the points of a purchase", () => {
        // 101 to 160: 60 * 5 + 2 * 7830
        expect(choose()).toEqual({ stat: 1, points: 60, price: 15960 });
    });
});

describe("chooseStatPurchase: step and reserve", () => {
    // From 100: 60 points cost 15960, 30 cost 7080, 10 cost 2160, 1 costs 207.
    it.each([
        [16961, 60, 15960],
        [16960, 30, 7080],
        [8081, 30, 7080],
        [8080, 10, 2160],
        [3161, 10, 2160],
        [3160, 1, 207],
        [1208, 1, 207],
    ])("takes the largest step that leaves more than the reserve: with %i it buys %i", (money, points, price) => {
        expect(choose({ money, reserve: 1000 })).toEqual({ stat: 1, points, price });
    });

    it("buys nothing when even one point would not leave more than the reserve", () => {
        expect(choose({ money: 1207, reserve: 1000 })).toBeUndefined();
    });
});

describe("chooseStatPurchase: cap", () => {
    it("may reach the cap exactly", () => {
        // 241 to 300: 60 * 5 + 2 * 16230
        expect(choose({ stats: [240, 300, 300], limit: 300 })).toEqual({ stat: 1, points: 60, price: 32760 });
        expect(choose({ stats: [299, 300, 300], limit: 300 })).toEqual({ stat: 1, points: 1, price: 605 });
    });

    it("takes a smaller step rather than pass the cap", () => {
        // 242 to 271: 30 * 5 + 2 * 7695
        expect(choose({ stats: [241, 300, 300], limit: 300 })).toEqual({ stat: 1, points: 30, price: 15540 });
    });

    it("buys nothing when every stat is at the cap", () => {
        expect(choose({ stats: [300, 300, 300], limit: 300 })).toBeUndefined();
    });
});

describe("chooseStatPurchase: order", () => {
    it.each([1, 2, 3])("buys the stat of class %i first", (heroClass) => {
        expect(choose({ heroClass })).toEqual({ stat: heroClass, points: 60, price: 15960 });
    });

    it.each([
        [1, [300, 100, 100], 3],
        [1, [300, 100, 300], 2],
        [2, [100, 300, 100], 1],
        [2, [300, 300, 100], 3],
        [3, [100, 100, 300], 2],
        [3, [100, 300, 300], 1],
    ])("goes backwards round the three: class %i with stats %j buys stat %i", (heroClass, stats, stat) => {
        expect(choose({ heroClass, stats, limit: 300 })).toEqual({ stat, points: 60, price: 15960 });
    });
});

describe("chooseStatPurchase: another stat while the main stat has room", () => {
    // The next point of a main stat at 100 costs 207, half of it is 103.5.
    it("is bought when it costs less than half of one point of the main stat", () => {
        expect(choose({ stats: [100, 100, 48], money: 150 })).toEqual({ stat: 3, points: 1, price: 103 });
    });

    it("is not bought when it costs more than that", () => {
        expect(choose({ stats: [100, 100, 49], money: 150 })).toBeUndefined();
    });

    it("takes the largest step that is cheap enough", () => {
        // Half of the point to 3001 is 4004.5; from 10, 60 points cost 5160 and 30 cost 1680.
        expect(choose({ stats: [3000, 3000, 10], money: 8000 })).toEqual({ stat: 3, points: 30, price: 1680 });
    });
});

describe("chooseStatPurchase: another stat when the main stat has no room for the step", () => {
    // The next point of a main stat at 5000 costs 18011; 60 points from 100 cost more than half of that.
    const short = { stats: [5000, 100, 100], money: 17000 };

    it("is bought although it is not cheap", () => {
        expect(choose({ ...short, limit: 5059 })).toEqual({ stat: 3, points: 60, price: 15960 });
    });

    it("has to be cheap when the step still just fits the main stat", () => {
        expect(choose({ ...short, limit: 5060 })).toEqual({ stat: 3, points: 30, price: 7080 });
    });
});
