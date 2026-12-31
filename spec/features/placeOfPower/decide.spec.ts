import { chooseGirls, fillPower, isStayTooLong, parsePowerNeeded, scoreTeam } from "../../../src/features/placeOfPower/decide";

// A girl sent into a place of power is locked there for hours, so the choice
// is pinned down here.
const girl = (id: number, power: number) => ({ id, power });

describe("fillPower -- filling a power budget", () => {
    it("takes a girl that fits", () => {
        expect(fillPower(100, [girl(1, 60)])).toEqual([girl(1, 60)]);
    });

    it("leaves a girl that does not fit", () => {
        expect(fillPower(50, [girl(1, 60)])).toEqual([]);
    });

    it("keeps going past a girl it could not afford", () => {
        // Works from the end of the list: 30 fits, 200 does not, 40 fits.
        expect(fillPower(100, [girl(1, 40), girl(2, 200), girl(3, 30)]))
            .toEqual([girl(3, 30), girl(1, 40)]);
    });

    it("stops once the budget is spent", () => {
        expect(fillPower(100, [girl(1, 60), girl(2, 70)])).toEqual([girl(2, 70)]);
    });

    it("returns nothing for an empty list", () => {
        expect(fillPower(100, [])).toEqual([]);
    });

    it("leaves the list it is given intact", () => {
        const list = [girl(1, 10), girl(2, 20)];
        fillPower(100, list);
        expect(list).toEqual([girl(1, 10), girl(2, 20)]);
    });
});

describe("chooseGirls -- which of the options wins", () => {
    it("returns nothing when there are no girls", () => {
        expect(chooseGirls(100, [])).toEqual([]);
    });

    it("prefers one girl who covers the power over two who also do", () => {
        expect(chooseGirls(100, [girl(1, 50), girl(2, 50), girl(3, 100)])).toEqual([girl(3, 100)]);
    });

    it("takes the pair when no single girl covers the power", () => {
        expect(chooseGirls(100, [girl(1, 50), girl(2, 50)])).toEqual([girl(2, 50), girl(1, 50)]);
    });

    it("keeps the earlier option on a tie", () => {
        expect(chooseGirls(100, [girl(1, 100), girl(2, 100)])).toEqual([girl(2, 100)]);
    });

    it("leaves the caller's list intact", () => {
        const list = [girl(1, 50), girl(2, 60)];
        chooseGirls(100, list);
        expect(list).toEqual([girl(1, 50), girl(2, 60)]);
    });

    it("also tries the first girl on her own", () => {
        // Any list with girl 2 spends 1 first, so the 100 no longer fits.
        expect(chooseGirls(100, [girl(1, 100), girl(2, 1)])).toEqual([girl(1, 100)]);
    });

    it("returns nothing when no girl fits the budget", () => {
        expect(chooseGirls(10, [girl(1, 50), girl(2, 60)])).toEqual([]);
    });

    it("never sends more power than the budget allows", () => {
        const chosen = chooseGirls(100, [girl(1, 30), girl(2, 45), girl(3, 55), girl(4, 70)]);
        expect(chosen.reduce((sum, g) => sum + g.power, 0)).toBeLessThanOrEqual(100);
    });
});

describe("scoreTeam", () => {
    it("is at most 1 and lower for more girls with the same power", () => {
        expect(scoreTeam(100, [girl(1, 100)])).toBe(1);
        // 0.5 * (1 + 0.28)
        expect(scoreTeam(100, [girl(1, 50)])).toBe(0.64);
    });

    it("weighs the power by one over the root of the team size", () => {
        // 0.5 * (1/2 + 0.28)
        expect(scoreTeam(100, [girl(1, 10), girl(2, 15), girl(3, 10), girl(4, 15)])).toBeCloseTo(0.39, 10);
    });
});

describe("parsePowerNeeded", () => {
    it.each([
        ["0/1.5k", 1500],
        ["0/2m", 2000000],
        ["10/850", 850],
        // 1.005 times the unit is a hair below the whole number in floating point.
        ["0/1.005k", 1005],
        ["0/1.005m", 1005000],
    ])("reads %s", (text, power) => {
        expect(parsePowerNeeded(text)).toBe(power);
    });
});

describe("isStayTooLong", () => {
    it.each([
        ["9h 30m", false],
        ["9h 31m", true],
        ["10h 0m", true],
        ["1d 2h", true],
        ["45m", false],
        ["9h31m", true],
        ["9h", false],
        ["10h", true],
        ["30s", false],
        ["9h 20m 40s", false],
        ["5 girls", true],
        // Without a time in it nothing says that the stay is short enough.
        ["", true],
        ["-", true],
        ["h m", true],
    ])("%j -> %s", (text, tooLong) => {
        expect(isStayTooLong(text, { days: "d", hours: "h", minutes: "m", seconds: "s" })).toBe(tooLong);
    });

    it.each([
        ["1j 2h", true],
        ["9h 30m", false],
    ])("reads the letters of the page's language: %j -> %s", (text, tooLong) => {
        expect(isStayTooLong(text, { days: "j", hours: "h", minutes: "m", seconds: "s" })).toBe(tooLong);
    });
});
