import { convertTimeToInt } from "../../src/game/timerText";

describe("convertTimeToInt", function () {
    it("default new time random between 15 and 17min", function () {
        let newTime = convertTimeToInt('');
        expect(newTime).toBeGreaterThanOrEqual(15 * 60);
        expect(newTime).toBeLessThanOrEqual(17 * 60);
        newTime = convertTimeToInt(undefined as unknown as string);
        expect(newTime).toBeGreaterThanOrEqual(15 * 60);
        expect(newTime).toBeLessThanOrEqual(17 * 60);
        newTime = convertTimeToInt(null as unknown as string);
        expect(newTime).toBeGreaterThanOrEqual(15 * 60);
        expect(newTime).toBeLessThanOrEqual(17 * 60);
        newTime = convertTimeToInt(' ');
        expect(newTime).toBeGreaterThanOrEqual(15 * 60);
        expect(newTime).toBeLessThanOrEqual(17 * 60);
    });
    it("Error case new time random between 15 and 17min", function () {
        let newTime = convertTimeToInt(' ');
        expect(newTime).toBeGreaterThanOrEqual(15 * 60);
        expect(newTime).toBeLessThanOrEqual(17 * 60);
        newTime = convertTimeToInt('1m 5');
        expect(newTime).toBeGreaterThanOrEqual(15 * 60);
        expect(newTime).toBeLessThanOrEqual(17 * 60);
        newTime = convertTimeToInt('99');
        expect(newTime).toBeGreaterThanOrEqual(15 * 60);
        expect(newTime).toBeLessThanOrEqual(17 * 60);
    });
    it("Some times", function () {
        expect(convertTimeToInt('12s')).toBe(12);
        expect(convertTimeToInt('6m 36s')).toBe(6 * 60 + 36);
        expect(convertTimeToInt('1h 27m')).toBe(3600 + 27*60);
        expect(convertTimeToInt('11d 17h')).toBe(1011600);
    });
});
