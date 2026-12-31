import { formatChange } from "../../../src/features/team/breakdownText";

describe("formatChange", () => {
    it.each([
        [0.011, "+1.10 %"],
        [-0.0108, "-1.08 %"],
        // Two decimals would show no difference where there is one.
        [0.00004, "+0.0040 %"],
        [-0.00004, "-0.0040 %"],
        // Float noise has no direction.
        [-1e-15, "0.00 %"],
        [0, "0.00 %"],
    ])("shows %d as %s", (change, text) => {
        expect(formatChange(change)).toBe(text);
    });
});
