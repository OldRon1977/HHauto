import { openTab } from "../../src/mechanics/openTab";

describe("openTab", () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    it("clicks a tab that is not shown and waits for its data", async () => {
        const click = jest.fn();
        let isLoaded = false;
        setTimeout(() => { isLoaded = true; }, 300);

        const opened = openTab("books", () => false, click, () => isLoaded, 1000);
        await jest.advanceTimersByTimeAsync(300);

        expect(await opened).toBe(true);
        expect(click).toHaveBeenCalledTimes(1);
    });

    it("does not click a tab that is shown but still loading", async () => {
        const click = jest.fn();
        let isLoaded = false;
        setTimeout(() => { isLoaded = true; }, 300);

        const opened = openTab("books", () => true, click, () => isLoaded, 1000);
        await jest.advanceTimersByTimeAsync(300);

        expect(await opened).toBe(true);
        expect(click).not.toHaveBeenCalled();
    });

    it("reports a tab whose data does not arrive", async () => {
        const opened = openTab("books", () => false, jest.fn(), () => false, 1000);
        await jest.advanceTimersByTimeAsync(1000);

        expect(await opened).toBe(false);
    });
});
