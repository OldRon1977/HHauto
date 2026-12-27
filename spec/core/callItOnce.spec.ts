import { callItOnce } from "../../src/core/callItOnce";

describe("callItOnce", () => {
    it("runs the function on the first call only and returns its value there", () => {
        let runs = 0;
        const once = callItOnce(() => { runs++; return "done"; });

        expect(runs).toBe(0);
        expect(once()).toBe("done");
        expect(once()).toBeUndefined();
        expect(runs).toBe(1);
    });

    it("does not try again after an error", () => {
        let runs = 0;
        const once = callItOnce(() => { runs++; throw new Error("no page"); });

        expect(once).toThrow("no page");
        expect(once()).toBeUndefined();
        expect(runs).toBe(1);
    });
});
