import { chooseWeakestOpponent } from "../../../src/features/pentaDrill/decide";

const opponent = (id: number, power: number) =>
    ({ player: { id_fighter: id, nickname: `Player_${id}`, total_power: power } });

describe("chooseWeakestOpponent", () => {
    it("takes the one with the lowest power", () => {
        const opponents = [opponent(1000, 500), opponent(1001, 90), opponent(1002, 1000)];
        expect(chooseWeakestOpponent(opponents)?.player.id_fighter).toBe(1001);
    });

    it("takes the first of equals", () => {
        const opponents = [opponent(1000, 500), opponent(1001, 90), opponent(1002, 90)];
        expect(chooseWeakestOpponent(opponents)?.player.id_fighter).toBe(1001);
    });

    it("has none for an empty list", () => {
        expect(chooseWeakestOpponent([])).toBeUndefined();
    });

    it("leaves the list in its order", () => {
        const opponents = [opponent(1000, 500), opponent(1001, 90)];
        chooseWeakestOpponent(opponents);
        expect(opponents.map(({ player }) => player.id_fighter)).toEqual([1000, 1001]);
    });
});
