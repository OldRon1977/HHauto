import { chooseFightOrder, chooseGirlsToKeep, sortWeakestFirst } from "../../src/mechanics/championTeam.pure";

const girl = (id: string, figure: number, damage: number) => ({ id_girl: id, figure, damage });
const idsOf = (girls: ({ id_girl: string } | null)[]) => girls.map((entry) => entry?.id_girl ?? null);

describe("chooseFightOrder", () => {
    it("takes the strongest girl of a pose first and nobody twice", () => {
        const girls = [girl("a", 1, 10), girl("b", 1, 30), girl("c", 2, 20)];

        expect(idsOf(chooseFightOrder(girls, [1, 2, 3, 4, 5])))
            .toEqual(["b", "c", null, null, null, "a", null, null, null, null]);
    });

    it("uses up the girls of a pose the champion asks for several times", () => {
        const girls = [girl("a", 7, 10), girl("b", 7, 30), girl("c", 7, 20)];

        expect(idsOf(chooseFightOrder(girls, [7, 7, 1, 7, 2])))
            .toEqual(["b", "c", null, "a", null, null, null, null, null, null]);
    });

    it("keeps the order of the team among equals", () => {
        expect(idsOf(chooseFightOrder([girl("a", 1, 10), girl("b", 1, 10)], [1, 1, 2, 3, 4])).slice(0, 2)).toEqual(["a", "b"]);
    });

    it("leaves the team it is given as it is", () => {
        const girls = [girl("a", 1, 10), girl("b", 1, 30)];

        chooseFightOrder(girls, [1, 2, 3, 4, 5]);
        sortWeakestFirst([...girls].reverse());

        expect(idsOf(girls)).toEqual(["a", "b"]);
    });
});

describe("chooseGirlsToKeep", () => {
    const POSES = [1, 2, 3, 4, 5];
    const girls = [girl("a", 1, 50), girl("b", 1, 40), girl("c", 2, 10), girl("d", 3, 30), girl("e", 3, 9)];

    it("leaves the place of a pose open when its best girl is missing or too weak", () => {
        expect(chooseGirlsToKeep(girls, POSES, { minDamage: 30, heroDamage: 0, keepSecondLine: false }))
            .toEqual(["a", -1, "d", -1, -1]);
    });

    it("counts a girl who reaches the threshold exactly with the hero's damage", () => {
        // c: 10 + 20 = 30
        expect(chooseGirlsToKeep(girls, POSES, { minDamage: 30, heroDamage: 20, keepSecondLine: false }))
            .toEqual(["a", "c", "d", -1, -1]);
        expect(chooseGirlsToKeep(girls, POSES, { minDamage: 30, heroDamage: 19, keepSecondLine: false }))
            .toEqual(["a", -1, "d", -1, -1]);
    });

    it("adds strong girls of the second line behind the first", () => {
        expect(chooseGirlsToKeep(girls, POSES, { minDamage: 30, heroDamage: 0, keepSecondLine: true }))
            .toEqual(["a", "d", "b"]);
    });

    it("keeps five girls at most", () => {
        const pairs = POSES.flatMap((pose) => [girl(`${pose}x`, pose, 100), girl(`${pose}y`, pose, 90)]);

        expect(chooseGirlsToKeep(pairs, POSES, { minDamage: 1, heroDamage: 0, keepSecondLine: true }))
            .toEqual(["1x", "2x", "3x", "4x", "5x"]);
    });
});
