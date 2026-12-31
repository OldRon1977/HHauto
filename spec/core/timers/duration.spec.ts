import { toHHMMSS, debugDate } from "../../../src/core/timers/duration";


describe("duration", function () {

    describe("toHHMMSS", function () {
        it("default", function () {
            expect(toHHMMSS(151220)).toBe('01:18:00:20');
            expect(toHHMMSS(583260)).toBe('06:18:01:00');
        });
    });

    describe("debugDate", function () {
        it("default", function () {
            expect(debugDate(151220)).toBe('{\"days\":1,\"hours\":18,\"minutes\":0,\"seconds\":20}');
            expect(debugDate(583260)).toBe('{\"days\":6,\"hours\":18,\"minutes\":1,\"seconds\":0}');
        });
    });
});
