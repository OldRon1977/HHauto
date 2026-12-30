import { claimAllAtOnce } from "../../src/mechanics/claimAllAtOnce";

describe("claimAllAtOnce", () => {
    let steps: string[];

    function createButton(name: string): HTMLButtonElement {
        const button = document.createElement("button");
        button.addEventListener("click", () => steps.push(`click ${name}`));
        return button;
    }

    beforeEach(() => {
        jest.useFakeTimers();
        steps = [];
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("clicks after half a second and leaves the page half a second later", () => {
        const button = createButton("claim all");
        claimAllAtOnce(() => [button], () => steps.push("clicked"), () => steps.push("leave"));

        jest.advanceTimersByTime(499);
        expect(steps).toEqual([]);
        jest.advanceTimersByTime(1);
        expect(steps).toEqual(["click claim all", "clicked"]);
        jest.advanceTimersByTime(499);
        expect(steps).toEqual(["click claim all", "clicked"]);
        jest.advanceTimersByTime(1);
        expect(steps).toEqual(["click claim all", "clicked", "leave"]);
    });

    it("clicks the button that is on the page at the click", () => {
        let buttons = [createButton("old")];
        claimAllAtOnce(() => buttons, () => undefined, () => undefined);
        buttons = [createButton("redrawn"), createButton("second")];

        jest.advanceTimersByTime(1000);
        expect(steps).toEqual(["click redrawn"]);
    });
});
