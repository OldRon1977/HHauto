import {
    chooseOpponent, chooseWantedOpponent, isRewardSkinOnly, judgeGirlReward, LAST_TIER,
} from "../../../src/features/season/decide";
import type { OpponentChoice } from "../../../src/features/season/decide";
import type { LoveRaid } from "../../../src/game/LoveRaid";
import type { BDSMSimu } from "../../../src/mechanics/BDSMSimu";
import type { ArenaOpponent } from "../../../src/mechanics/seasonArena";

const GOOD_SIMU: BDSMSimu = { win: 95, scoreClass: 'plus' } as BDSMSimu;
const NEUTRAL_SIMU: BDSMSimu = { win: 65, scoreClass: 'close' } as BDSMSimu;
const BAD_SIMU: BDSMSimu = { win: 5, scoreClass: 'minus' } as BDSMSimu;

const OPPO_A: ArenaOpponent = { mojo: 20, exp: 8, aff: 8, simu: GOOD_SIMU };
const OPPO_B: ArenaOpponent = { mojo: 15, exp: 8, aff: 8, simu: NEUTRAL_SIMU };
const OPPO_C: ArenaOpponent = { mojo: 10, exp: 8, aff: 8, simu: BAD_SIMU };

interface Situation extends Partial<OpponentChoice> {
    tier?: number;
}

/** The chosen index; unless a test says otherwise on the last tier with 1 of 10 kisses. */
function choose(opponents: ArenaOpponent[], { tier = LAST_TIER, ...changes }: Situation = {}) {
    return chooseOpponent(opponents, {
        isLastTierPassed: tier > LAST_TIER,
        isLowMojoPreferred: false,
        isLowMojoSkipped: false,
        kisses: 1,
        kissCap: 10,
        ...changes,
    });
}

describe("chooseOpponent", () => {
    it("Same oppo", () => {
        expect(choose([OPPO_A, OPPO_A, OPPO_A])).toBe(0);
        expect(choose([OPPO_B, OPPO_B, OPPO_B])).toBe(0);
        expect(choose([OPPO_C, OPPO_C, OPPO_C])).toBe(0);
    });

    it("One good oppo", () => {
        expect(choose([OPPO_A, OPPO_B, OPPO_C])).toBe(0);
        expect(choose([OPPO_B, OPPO_A, OPPO_C])).toBe(1);
        expect(choose([OPPO_C, OPPO_B, OPPO_A])).toBe(2);
    });

    it("same orange flag but better score", () => {
        const OPPO_BA = { ...OPPO_B };
        OPPO_BA.simu = { ...OPPO_B.simu };
        OPPO_BA.simu.win = 70;
        expect(choose([OPPO_B, OPPO_BA, OPPO_C])).toBe(1);
        const OPPO_BB = { ...OPPO_B };
        OPPO_BB.simu = { ...OPPO_B.simu };
        OPPO_BB.simu.win = 75;
        expect(choose([OPPO_B, OPPO_BA, OPPO_BB])).toBe(2);
    });

    it("same red flag but better mojo", () => {
        const OPPO_CA = { ...OPPO_C };
        OPPO_CA.mojo = 15;
        expect(choose([OPPO_C, OPPO_CA, OPPO_C])).toBe(1);

        const OPPO_CB = { ...OPPO_C };
        OPPO_CB.mojo = 18;
        expect(choose([OPPO_C, OPPO_CA, OPPO_CB])).toBe(2);
    });

    it("same red flag same mojo but better score", () => {
        const OPPO_CA = { ...OPPO_C };
        OPPO_CA.simu = { ...OPPO_C.simu };
        OPPO_CA.simu.win = 15;
        expect(choose([OPPO_C, OPPO_CA, OPPO_C])).toBe(1);

        const OPPO_CB = { ...OPPO_C };
        OPPO_CB.simu = { ...OPPO_C.simu };
        OPPO_CB.simu.win = 16;
        expect(choose([OPPO_C, OPPO_CA, OPPO_CB])).toBe(2);
    });

    it("same green flag but better mojo", () => {
        const OPPO_AA = { ...OPPO_A };
        OPPO_AA.mojo = 22;
        expect(choose([OPPO_A, OPPO_AA, OPPO_A])).toBe(1);

        const OPPO_AB = { ...OPPO_A };
        OPPO_AB.mojo = 23;
        expect(choose([OPPO_A, OPPO_AA, OPPO_AB])).toBe(2);
    });

    it("same green flag same mojo but better gains", () => {
        const OPPO_AA = { ...OPPO_A };
        OPPO_AA.aff = 9;
        expect(choose([OPPO_A, OPPO_AA, OPPO_A])).toBe(1);

        const OPPO_AB = { ...OPPO_A };
        OPPO_AB.aff = 10;
        expect(choose([OPPO_A, OPPO_AA, OPPO_AB])).toBe(2);
    });

    it("same green flag same mojo same gains but better score", () => {
        const OPPO_AA = { ...OPPO_A };
        OPPO_AA.simu = { ...OPPO_A.simu };
        OPPO_AA.simu.win = 97;
        expect(choose([OPPO_A, OPPO_AA, OPPO_A])).toBe(1);

        const OPPO_AB = { ...OPPO_A };
        OPPO_AB.simu = { ...OPPO_A.simu };
        OPPO_AB.simu.win = 98;
        expect(choose([OPPO_A, OPPO_AA, OPPO_AB])).toBe(2);
    });

    it("same green flag but better mojo and then better gains", () => {
        const OPPO_AA = { ...OPPO_A };
        OPPO_AA.mojo = 22;
        expect(choose([OPPO_A, OPPO_AA, OPPO_A])).toBe(1);

        const OPPO_AB = { ...OPPO_A };
        OPPO_AB.mojo = 22;
        OPPO_AB.aff = 10;
        expect(choose([OPPO_A, OPPO_AA, OPPO_AB])).toBe(2);
        expect(choose([OPPO_A, OPPO_AB, OPPO_AA])).toBe(1);
    });

    it("same green flag but better gains and then better mojo", () => {
        const OPPO_AA = { ...OPPO_A };
        OPPO_AA.aff = 10;

        const OPPO_AB = { ...OPPO_A };
        OPPO_AB.mojo = 22;
        expect(choose([OPPO_A, OPPO_AA, OPPO_AB])).toBe(2);
    });
});

describe("chooseOpponent, which difference decides", () => {
    const withWin = (opponent: ArenaOpponent, win: number, changes: Partial<ArenaOpponent> = {}): ArenaOpponent =>
        ({ ...opponent, ...changes, simu: { ...opponent.simu, win } });

    it("waits when there is no opponent", () => {
        expect(choose([])).toBe(-1);
    });

    it("counts experience as a gain, like affection", () => {
        expect(choose([OPPO_A, { ...OPPO_A, exp: 9 }])).toBe(1);
    });

    it("green: mojo comes before the win chance, after the last tier the win chance comes first", () => {
        const opponents = [withWin(OPPO_A, 95, { mojo: 22 }), withWin(OPPO_A, 97, { mojo: 20 })];
        expect(choose(opponents)).toBe(0);
        expect(choose(opponents, { tier: 64 })).toBe(1);
    });

    it("orange: only the win chance counts, not the mojo", () => {
        expect(choose([withWin(OPPO_B, 65, { mojo: 15 }), withWin(OPPO_B, 60, { mojo: 30 })])).toBe(0);
    });

    it("red: the win chance decides at equal mojo, not the gains", () => {
        expect(choose([withWin(OPPO_C, 5, { aff: 10 }), withWin(OPPO_C, 15, { aff: 8 })])).toBe(1);
    });

    it("green: keeps the opponent with the most gains against a later one with fewer", () => {
        const opponents = [{ ...OPPO_A, aff: 8 }, { ...OPPO_A, aff: 12 }, { ...OPPO_A, aff: 10 }];
        expect(choose(opponents)).toBe(1);
        expect(choose(opponents, { tier: 64 })).toBe(1);
    });

    it("green: compares the gains with those of the opponent chosen so far, not of one it has passed over", () => {
        const byMojo = [
            { ...OPPO_A, mojo: 20, aff: 8 },
            { ...OPPO_A, mojo: 22, aff: 2 },
            { ...OPPO_A, mojo: 22, aff: 4 },
        ];
        expect(choose(byMojo)).toBe(2);
        expect(choose(byMojo, { tier: 64 })).toBe(2);

        const byWin = [
            withWin(OPPO_A, 95, { aff: 8 }),
            withWin(OPPO_A, 97, { aff: 2 }),
            withWin(OPPO_A, 97, { aff: 4 }),
        ];
        expect(choose(byWin, { tier: 64 })).toBe(2);
    });
});

describe("chooseOpponent after the last tier", () => {
    const tier = 64;

    it("same green flag but better gains and then better mojo", () => {
        const OPPO_AA = { ...OPPO_A };
        OPPO_AA.aff = 10;

        const OPPO_AB = { ...OPPO_A };
        OPPO_AB.mojo = 22;
        expect(choose([OPPO_A, OPPO_AA, OPPO_AB], { tier })).toBe(2);
    });

    it("same green flag same mojo same gains but better score", () => {
        const OPPO_AA = { ...OPPO_A };
        OPPO_AA.simu = { ...OPPO_A.simu };
        OPPO_AA.mojo = 25;
        OPPO_AA.simu.win = 97;
        expect(choose([OPPO_A, OPPO_AA, OPPO_A], { tier })).toBe(1);

        const OPPO_AB = { ...OPPO_A };
        OPPO_AB.simu = { ...OPPO_A.simu };
        OPPO_AA.mojo = 5;
        OPPO_AB.simu.win = 98;
        expect(choose([OPPO_A, OPPO_AA, OPPO_AB], { tier })).toBe(2);
    });
});

// Low points (#1360): the flag order stays as it is and the mojo tie-break
// turns around. Each case is pinned without the preference as well.
describe("chooseOpponent preferring low mojo", () => {
    const prefer = { isLowMojoPreferred: true };

    it("takes the green opponent worth the fewest mojo", () => {
        const OPPO_MORE = { ...OPPO_A };
        OPPO_MORE.mojo = 22;
        const OPPO_LESS = { ...OPPO_A };
        OPPO_LESS.mojo = 18;

        expect(choose([OPPO_A, OPPO_MORE, OPPO_LESS])).toBe(1);
        expect(choose([OPPO_A, OPPO_MORE, OPPO_LESS], prefer)).toBe(2);
    });

    it("still prefers a green opponent over an orange one", () => {
        expect(choose([OPPO_A, OPPO_B, OPPO_C], prefer)).toBe(0);
    });

    it("keeps gains as the tie-break below mojo", () => {
        const OPPO_LESS = { ...OPPO_A };
        OPPO_LESS.mojo = 18;
        const OPPO_LESS_RICHER = { ...OPPO_A };
        OPPO_LESS_RICHER.mojo = 18;
        OPPO_LESS_RICHER.aff = 10;

        expect(choose([OPPO_A, OPPO_LESS, OPPO_LESS_RICHER], prefer)).toBe(2);
    });

    it("takes the red opponent worth the fewest mojo when all three are red", () => {
        const OPPO_MORE = { ...OPPO_C };
        OPPO_MORE.mojo = 12;
        const OPPO_LESS = { ...OPPO_C };
        OPPO_LESS.mojo = 8;

        expect(choose([OPPO_C, OPPO_MORE, OPPO_LESS])).toBe(1);
        expect(choose([OPPO_C, OPPO_MORE, OPPO_LESS], prefer)).toBe(2);
    });

    it("takes the fewest mojo behind the win chance after the season ended", () => {
        const OPPO_MORE = { ...OPPO_A };
        OPPO_MORE.mojo = 22;
        const OPPO_LESS = { ...OPPO_A };
        OPPO_LESS.mojo = 18;
        const OPPO_SAFER = { ...OPPO_A };
        OPPO_SAFER.mojo = 22;
        OPPO_SAFER.simu = { ...OPPO_A.simu };
        OPPO_SAFER.simu.win = 99;

        expect(choose([OPPO_MORE, OPPO_LESS, OPPO_SAFER], { ...prefer, tier: 64 })).toBe(2);
        expect(choose([OPPO_MORE, OPPO_LESS, OPPO_A], { ...prefer, tier: 64 })).toBe(1);
    });

    it("does not wait for more mojo while low points is on", () => {
        const OPPO_POOR = { ...OPPO_A };
        OPPO_POOR.mojo = 5;
        const skip = { isLowMojoSkipped: true, tier: 20 };

        expect(choose([OPPO_POOR, OPPO_POOR, OPPO_POOR], skip)).toBe(-1);
        expect(choose([OPPO_POOR, OPPO_POOR, OPPO_POOR], { ...skip, ...prefer })).toBe(0);
    });
});

describe("chooseOpponent low mojo", () => {
    const OPPO_AA = { ...OPPO_A, mojo: 5 };
    const three = [OPPO_AA, OPPO_AA, OPPO_AA];
    const skip = { isLowMojoSkipped: true };

    it("low mojo", () => {
        expect(choose(three, { ...skip, tier: 20 })).toBe(-1);
    });

    it("low mojo and end season", () => {
        expect(choose(three, { ...skip, tier: 64 })).toBe(0);
    });

    it("low mojo, energy max", () => {
        expect(choose(three, { ...skip, tier: 20, kisses: 10 })).toBe(0);
    });

    it("low mojo, energy not max with cards", () => {
        expect(choose(three, { ...skip, tier: 20, kisses: 11, kissCap: 15 })).toBe(-1);
    });

    it("low mojo, energy max with cards", () => {
        expect(choose(three, { ...skip, tier: 20, kisses: 15, kissCap: 15 })).toBe(0);
    });

    it("skips below 8 mojo, fights from 8 on", () => {
        const seven = { ...OPPO_A, mojo: 7 };
        const eight = { ...OPPO_A, mojo: 8 };
        expect(choose([seven, seven, seven], { ...skip, tier: 20 })).toBe(-1);
        expect(choose([eight, eight, eight], { ...skip, tier: 20 })).toBe(0);
    });

    it("stops waiting one kiss below the cap, where the next kiss would fill it", () => {
        expect(choose(three, { ...skip, tier: 20, kisses: 8, kissCap: 10 })).toBe(-1);
        expect(choose(three, { ...skip, tier: 20, kisses: 9, kissCap: 10 })).toBe(0);
    });
});

describe("chooseWantedOpponent", () => {
    const chooseWanted = (opponents: ArenaOpponent[], isWanted: boolean[], isLowMojoSkipped = false) =>
        chooseWantedOpponent(opponents, isWanted, {
            isLastTierPassed: false, isLowMojoPreferred: false, isLowMojoSkipped, kisses: 1, kissCap: 10,
        });

    it("takes the best of the wanted ones, whoever else is there", () => {
        const opponents = [{ ...OPPO_A, mojo: 30 }, OPPO_B, OPPO_A];
        expect(chooseWanted(opponents, [true, true, true])).toBe(0);
        expect(chooseWanted(opponents, [false, true, true])).toBe(2);
        expect(chooseWanted(opponents, [false, true, false])).toBe(1);
    });

    it("says so when nobody is wanted", () => {
        expect(chooseWanted([OPPO_A, OPPO_A, OPPO_A], [false, false, false])).toBe("noReward");
    });

    it("takes a red one only when all are red", () => {
        expect(chooseWanted([OPPO_A, OPPO_C, OPPO_C], [false, true, true])).toBe("noReward");
        expect(chooseWanted([OPPO_C, OPPO_C, OPPO_C], [false, true, false])).toBe(1);
    });

    it("waits for more mojo like the choice among all", () => {
        const opponents = [{ ...OPPO_A, mojo: 30 }, { ...OPPO_A, mojo: 7 }, { ...OPPO_A, mojo: 30 }];
        expect(chooseWanted(opponents, [false, true, false])).toBe(1);
        expect(chooseWanted(opponents, [false, true, false], true)).toBe(-1);
    });
});

describe("judgeGirlReward (#1926)", () => {
    it("is unknown without opponent rewards or a shard list", () => {
        expect(judgeGirlReward(undefined)).toBe("unknown");
        expect(judgeGirlReward(null)).toBe("unknown");
        expect(judgeGirlReward({})).toBe("unknown");
        expect(judgeGirlReward({ shards: [] })).toBe("unknown");
    });

    it("is a girl while one reward girl is not owned", () => {
        expect(judgeGirlReward({ shards: [{ is_girl_owned: false }], grade_skins: [{}] })).toBe("girl");
        expect(judgeGirlReward({ shards: [{ is_girl_owned: true }, { is_girl_owned: false }] })).toBe("girl");
    });

    it("counts an entry without is_girl_owned as not owned, as the game does", () => {
        expect(judgeGirlReward({ shards: [{}], grade_skins: [{}] })).toBe("girl");
    });

    it("is skin only when every reward girl is owned and a skin is listed", () => {
        expect(judgeGirlReward({ shards: [{ is_girl_owned: true }], grade_skins: [{}] })).toBe("skinOnly");
    });

    it("is none when every reward girl is owned and no skin is listed", () => {
        expect(judgeGirlReward({ shards: [{ is_girl_owned: true }] })).toBe("none");
        expect(judgeGirlReward({ shards: [{ is_girl_owned: true }], grade_skins: [] })).toBe("none");
    });
});

describe("isRewardSkinOnly", () => {
    const seasonRaids = (...pairs: [number, number][]) =>
        pairs.map(([id_girl, girl_shards]) => ({ id_girl, girl_shards, raid_module_type: 'season' }) as LoveRaid);

    it("returns false when no data-rewards are given", () => {
        expect(isRewardSkinOnly([], seasonRaids([4444, 100]))).toBe(false);
    });

    it("returns false for malformed data-rewards", () => {
        expect(isRewardSkinOnly(['not json'], seasonRaids([4444, 100]))).toBe(false);
    });

    it("returns false when no season raid data is stored", () => {
        expect(isRewardSkinOnly(['[{"id_girl":4444}]'], [])).toBe(false);
    });

    it("returns false while the raid girl still misses shards", () => {
        expect(isRewardSkinOnly(['[{"id_girl":4444}]'], seasonRaids([4444, 50]))).toBe(false);
    });

    it("returns false for a reward girl unknown to the raid data", () => {
        expect(isRewardSkinOnly(['[{"id_girl":5555}]'], seasonRaids([4444, 100]))).toBe(false);
    });

    it("returns true when the reward girl is fully owned", () => {
        expect(isRewardSkinOnly(['[{"id_girl":4444}]'], seasonRaids([4444, 100]))).toBe(true);
    });

    it("returns false for data-rewards that are valid JSON but no list", () => {
        expect(isRewardSkinOnly(['{"id_girl":4444}'], seasonRaids([4444, 100]))).toBe(false);
    });

    it("returns true whatever the raids of other girls say", () => {
        expect(isRewardSkinOnly(['[{"id_girl":4444}]'], seasonRaids([4444, 100], [5555, 20]))).toBe(true);
    });

    it("returns false when only one of two reward girls is fully owned", () => {
        expect(isRewardSkinOnly(['[{"id_girl":4444}]', '[{"id_girl":5555}]'],
            seasonRaids([4444, 100], [5555, 20]))).toBe(false);
    });
});
