import { randomInterval } from "../../src/core/random";

describe("randomInterval", () => {
    afterEach(() => { jest.restoreAllMocks(); });

    // The browser draws from 0 (included) to 1 (excluded). 10 to 20 are eleven
    // numbers, so each one gets 1/11 of that range.
    it.each([
        [0, 10],
        [0.09, 10],
        [0.1, 11],
        [0.5, 15],
        [0.999999, 20],
    ])("a draw of %d gives %d for 10 to 20", (draw, expected) => {
        jest.spyOn(Math, "random").mockReturnValue(draw);
        expect(randomInterval(10, 20)).toBe(expected);
    });
});
