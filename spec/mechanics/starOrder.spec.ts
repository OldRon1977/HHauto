import { sortByStars } from "../../src/mechanics/teamGearGirls";

// "Star gear" gives the strongest items to the first girls of the list, so the
// list must put the girl with most stars first, then the higher level.

describe("sortByStars", () => {
    const ids = (girls: { id_girl: number }[]) => girls.map((girl) => girl.id_girl);

    it("puts the girl with most stars first", () => {
        const girls = [
            { id_girl: 1, stars: 3, level: 50 },
            { id_girl: 2, stars: 6, level: 10 },
            { id_girl: 3, stars: 5, level: 90 },
        ];
        expect(ids(sortByStars(girls))).toEqual([2, 3, 1]);
    });

    it("breaks a tie in stars by the higher level", () => {
        const girls = [
            { id_girl: 1, stars: 5, level: 20 },
            { id_girl: 2, stars: 5, level: 80 },
        ];
        expect(ids(sortByStars(girls))).toEqual([2, 1]);
    });

    it("breaks a tie in stars and level by the lower id", () => {
        const girls = [
            { id_girl: 9, stars: 5, level: 80 },
            { id_girl: 4, stars: 5, level: 80 },
        ];
        expect(ids(sortByStars(girls))).toEqual([4, 9]);
    });

    it("returns a copy and keeps the input order", () => {
        const girls = [{ id_girl: 1, stars: 3, level: 1 }, { id_girl: 2, stars: 5, level: 1 }];
        sortByStars(girls);
        expect(ids(girls)).toEqual([1, 2]);
    });
});
