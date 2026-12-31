import { chooseOrbsLeft, isWithoutGirls } from "../../../src/features/pachinko/decide";
import type { PrizeState } from "../../../src/features/pachinko/decide";

/** Unless a test says otherwise a pachinko with girls shows its prizes and no girl is left. */
function isDone(changes: Partial<PrizeState> = {}) {
    return isWithoutGirls({ panelType: "event", girlsToWin: 0, arePrizesShown: true, ...changes });
}

describe("isWithoutGirls", () => {
    it("is true only when no girl is left to win", () => {
        expect(isDone({ girlsToWin: 0 })).toBe(true);
        expect(isDone({ girlsToWin: -1 })).toBe(true);
        expect(isDone({ girlsToWin: 1 })).toBe(false);
    });

    it("takes no count for an answer while the prizes are not shown", () => {
        expect(isDone({ arePrizesShown: false })).toBe(false);
    });

    it("is false for the equipment pachinko, which never offers girls", () => {
        expect(isDone({ panelType: "equipment" })).toBe(false);
    });
});

describe("chooseOrbsLeft", () => {
    it("prefers the count in the answer to the one on the page", () => {
        expect(chooseOrbsLeft(3, 8)).toBe(3);
        expect(chooseOrbsLeft(0, 8)).toBe(0);
    });

    it("counts by the page without a usable answer", () => {
        expect(chooseOrbsLeft(undefined, 8)).toBe(8);
        expect(chooseOrbsLeft(-1, 8)).toBe(8);
    });
});
