// A colour blessing of the running week on girls with two colours. The game
// counts colour 1 or colour 2 (measured, header of blessingForecast.ts). The
// girls and their colours are real, their stats and the blessing are set here.

import { detectActiveBlessings } from "../../../src/features/team/blessings";
import { buildTeamCandidates } from "../../../src/features/team/teamCandidates";
import { toGirlData } from "../../../src/features/team/teamGirl";
import { catalogueGirl } from "../../testHelpers/GirlCatalogue";

/** Golden eyes, FD0, as colour 1. Elphiba (light) has the leader skill Shield. */
const GOLDEN_FIRST = [151672777, 187483226, 202895194, 217603698, 279877173, 284851282];
/** Blue, green or pink eyes with golden as colour 2. */
const GOLDEN_SECOND = [488388001, 116146810, 112655261, 512498327];
/** No golden eyes at all, one girl of each element but water. */
const OTHERS = [110876396, 101336873, 101669550, 41414350, 115061466, 103402423, 104186691];

/** The girl as the edit-team page lists her, with `sum` as her stats after the blessing. */
function pageGirl(id: number, sum: number, percents: number[]) {
    const girl = catalogueGirl(id);
    const third = sum / 3;
    return {
        ...girl,
        level: 750, graded: girl.nb_grades, position_img: `${girl.figure}.png`,
        caracs: { carac1: third, carac2: third, carac3: third },
        blessing_bonuses: percents.length > 0 ? { pvp_v3: { carac1: percents, carac2: percents, carac3: percents } } : [],
        can_be_blessed: percents.length > 0,
    };
}

const blessed = (ids: number[]) => ids.map((id) => toGirlData(pageGirl(id, 18_000, [25])));
const unblessed = (ids: number[]) => ids.map((id) => toGirlData(pageGirl(id, 18_750, [])));
const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);

describe("a running colour blessing and girls with two colours", () => {
    it("is recognised when many of its girls carry the colour as their second", () => {
        const girls = [...blessed([...GOLDEN_FIRST.slice(0, 4), ...GOLDEN_SECOND]), ...unblessed(OTHERS)];

        expect(detectActiveBlessings(girls)).toEqual([
            { kind: "eyeColor", value: "FD0", percent: 25, pool_size: 8 },
        ]);
    });

    it("gives a candidate team of its seven girls when one has the colour as her second", () => {
        const seven = [...GOLDEN_FIRST, GOLDEN_SECOND[0]];

        const teams = buildTeamCandidates([...blessed(seven), ...unblessed(OTHERS)])
            .map((team) => sorted(team.map((girl) => girl.id_girl)));

        expect(teams).toContainEqual(sorted(seven));
    });

    it("is recognised by a second hair colour as well", () => {
        // Lihua black and pink, Isis blue and golden, Fae Fanny & Fione red and
        // pink; Analy and Karaya have pink as colour 1.
        const pink = [202895194, 131512895, 284851282, 113657873];
        const girls = [...blessed(pink), ...unblessed([110876396, 101336873, 103402423, 104186691, 488388001])];

        expect(detectActiveBlessings(girls)).toEqual([
            { kind: "hairColor", value: "F0F", percent: 25, pool_size: 4 },
        ]);
    });
});
