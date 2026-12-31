// Spec-driven team builder tests.

import { buildTeamCandidates } from '../../../src/features/team/teamCandidates';
import type { GirlData, RarityType } from '../../../src/features/team/teamGirl';
import type { ElementType } from '../../../src/game/types/FighterTypes';

/** GirlData plus the game's raw fields that detectActiveBlessings also reads. */
type RawGirl = GirlData & {
    can_be_blessed?: boolean;
    blessing_bonuses?: unknown;
    eye_color1?: string;
    hair_color1?: string;
    position_img?: string;
};

let nextId = 1;

function girl(overrides: Partial<RawGirl> = {}): GirlData {
    const id = overrides.id_girl ?? nextId++;
    return {
        id_girl: id,
        name: 'Girl_' + id,
        carac1: 1000,
        carac2: 1000,
        carac3: 1000,
        level: 750,
        graded: 5,
        nb_grades: 5,
        class: 1,
        element: 'fire' as ElementType,
        rarity: 'mythic' as RarityType,
        eyeColor: 'F00',
        ...overrides,
    } as GirlData;
}

beforeEach(() => { nextId = 1; });

/** The first candidate: the stat-sum winner. */
const strongest = (girls: GirlData[]): GirlData[] => buildTeamCandidates(girls)[0];
const ids = (team: GirlData[]): number[] => team.map(g => g.id_girl);

// Helper to attach a blessing percent list to a girl in a way that
// detectActiveBlessings will see.
function setBlessing(g: GirlData, percents: number[]): GirlData {
    const raw: RawGirl = g;
    raw.can_be_blessed = true;
    raw.blessing_bonuses = {
        pvp_v3: { carac1: percents, carac2: percents, carac3: percents },
    };
    return g;
}

describe('teamCandidates -- entry contract', () => {

    it('returns no team when no eligible girls exist at all', () => {
        expect(buildTeamCandidates([girl({ rarity: 'epic' })])).toEqual([]);
    });

    it('returns a 7-girl team when the eligible pool is large enough', () => {
        const girls = Array.from({ length: 10 }, (_, i) => girl({
            id_girl: 100 + i,
            element: i % 2 === 0 ? 'fire' : 'darkness',
            eyeColor: 'F00',
            carac3: 5000 - i,
        }));
        expect(strongest(girls)).toHaveLength(7);
    });
});

describe('teamCandidates -- emergency fallback (pool < 7)', () => {

    it('returns a team smaller than 7 sorted by caracs_sum desc when pool < 7', () => {
        const girls = [
            girl({ id_girl: 1, carac3: 5000 }),
            girl({ id_girl: 2, carac3: 6000 }),
            girl({ id_girl: 3, carac3: 4000 }),
            girl({ id_girl: 4, carac3: 7000 }),
        ];
        // The only candidate, sorted by caracs_sum desc:
        // 4 (9000) > 2 (8000) > 1 (7000) > 3 (6000)
        expect(buildTeamCandidates(girls).map(ids)).toEqual([[4, 2, 1, 3]]);
    });

    it('puts Submissive (light) before Voyeur (psychic) and Playful (sun) on equal stats', () => {
        // Element strength table: Submissive 1.025, Voyeur and Playful 1.00.
        const girls = [
            girl({ id_girl: 1, element: 'psychic' }),
            girl({ id_girl: 2, element: 'sun' }),
            girl({ id_girl: 3, element: 'light' }),
        ];
        expect(ids(strongest(girls))).toEqual([3, 1, 2]);
    });

    it('keeps the eligibility filter (no epic in fallback team)', () => {
        const girls = [
            girl({ id_girl: 1, rarity: 'mythic', carac3: 5000 }),
            girl({ id_girl: 2, rarity: 'epic', carac3: 99999 }),
        ];
        expect(ids(strongest(girls))).toEqual([1]);
    });
});

describe('teamCandidates -- no blessings', () => {

    it('builds the cluster from the dominant trait sub-group', () => {
        // 7 girls in eyeColor=F00 cluster, all fire/darkness.
        const blueEyes = Array.from({ length: 7 }, (_, i) => girl({
            id_girl: 200 + i,
            element: i % 2 === 0 ? 'fire' : 'darkness',
            eyeColor: 'F00',
            carac3: 5000,
        }));
        // Some hairColor=blonde noise that should NOT win.
        const blondes = Array.from({ length: 4 }, (_, i) => girl({
            id_girl: 300 + i,
            element: 'light',
            hairColor: 'FFF',
            carac3: 4000,
        }));
        // A blonde Mythic Shield leads, the cluster fills positions 2-7.
        const team = strongest([...blueEyes, ...blondes]);
        expect(team[0].element).toBe('light');
        expect(ids(team.slice(1))).toEqual([201, 203, 205, 200, 202, 204]);
    });
});

describe('teamCandidates -- best of three candidate teams', () => {

    // Helpers below mix Mythic and Legendary 5* so detectActiveBlessings
    // does not synthesise a rarity-as-blessing candidate (which fires
    // when 100% of the blessed pool happens to share a rarity, an
    // artifact of small synthetic pools).
    const NOISE_TRAITS = ['NOISE_A', 'NOISE_B', 'NOISE_C', 'NOISE_D', 'NOISE_E', 'NOISE_F', 'NOISE_G', 'NOISE_H'];
    const NOISE_ZODIAC = ['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8'];
    const NOISE_POSITION = ['1', '2', '3', '4', '5'];

    function asBless1(g: GirlData, idx: number): GirlData {
        const raw: RawGirl = g;
        if (idx % 2 === 1) {
            raw.rarity = 'legendary';
            raw.nb_grades = 5;
        }
        raw.eyeColor = 'F00';
        raw.eye_color1 = 'F00';
        const noiseHair = NOISE_TRAITS[idx % NOISE_TRAITS.length];
        raw.hairColor = noiseHair;
        raw.hair_color1 = noiseHair;
        raw.zodiac = NOISE_ZODIAC[idx % NOISE_ZODIAC.length];
        raw.position = NOISE_POSITION[idx % NOISE_POSITION.length];
        raw.position_img = NOISE_POSITION[idx % NOISE_POSITION.length] + '.png';
        return setBlessing(g, [40]);
    }
    function asBless2(g: GirlData, idx: number): GirlData {
        const raw: RawGirl = g;
        if (idx % 2 === 1) {
            raw.rarity = 'legendary';
            raw.nb_grades = 5;
        }
        raw.hairColor = '0F0';
        raw.hair_color1 = '0F0';
        const noiseEye = NOISE_TRAITS[idx % NOISE_TRAITS.length];
        raw.eyeColor = noiseEye;
        raw.eye_color1 = noiseEye;
        raw.zodiac = NOISE_ZODIAC[idx % NOISE_ZODIAC.length];
        raw.position = NOISE_POSITION[idx % NOISE_POSITION.length];
        raw.position_img = NOISE_POSITION[idx % NOISE_POSITION.length] + '.png';
        return setBlessing(g, [25]);
    }

    it('picks the bless1 team when bless1 carriers have the strongest sum', () => {
        // 7 strong bless1 girls (eye=F00, +40%) vs 7 weaker bless2 girls.
        const bless1 = Array.from({ length: 7 }, (_, i) => asBless1(girl({
            id_girl: 100 + i,
            element: i % 2 === 0 ? 'fire' : 'darkness',
            carac3: 6000,
        }), i));
        const bless2 = Array.from({ length: 7 }, (_, i) => asBless2(girl({
            id_girl: 200 + i,
            element: 'light',
            carac3: 4000,
        }), i));
        // A bless2 Mythic Shield leads the bless1 girls.
        const team = strongest([...bless1, ...bless2]);
        expect(team[0].element).toBe('light');
        expect(team.slice(1).filter(g => g.eyeColor === 'F00')).toHaveLength(6);
    });

    it('picks the bless2 team when bless2 carriers outscore bless1 and the default pool', () => {
        // 7 weaker bless1 girls vs 7 strong bless2 girls.
        const bless1 = Array.from({ length: 7 }, (_, i) => asBless1(girl({
            id_girl: 100 + i,
            element: i % 2 === 0 ? 'fire' : 'darkness',
            carac3: 4000,
        }), i));
        const bless2 = Array.from({ length: 7 }, (_, i) => asBless2(girl({
            id_girl: 200 + i,
            element: i % 2 === 0 ? 'light' : 'nature',
            carac3: 7000,
        }), i));
        expect(strongest([...bless1, ...bless2]).filter(g => g.hairColor === '0F0')).toHaveLength(7);
    });

    it('still builds a full team when no blessing pool can build 7 girls', () => {
        // Only 3 bless1 girls (cannot fill 7), no bless2 girls. Default
        // pool has 8 unblessed girls.
        const tooFew = Array.from({ length: 3 }, (_, i) => asBless1(girl({
            id_girl: 100 + i,
            element: 'fire',
            carac3: 4000,
        }), i));
        const unblessed = Array.from({ length: 8 }, (_, i) => girl({
            id_girl: 200 + i,
            element: i % 2 === 0 ? 'fire' : 'darkness',
            eyeColor: 'F00',
            carac3: 4000,
        }));
        expect(strongest([...tooFew, ...unblessed])).toHaveLength(7);
    });

    it('prefers bless1 when bless1 and bless2 teams tie on sum', () => {
        // Identical strengths -> stable tiebreak: bless1 wins.
        const bless1 = Array.from({ length: 7 }, (_, i) => asBless1(girl({
            id_girl: 100 + i,
            element: i % 2 === 0 ? 'fire' : 'darkness',
            carac3: 5000,
        }), i));
        const bless2 = Array.from({ length: 7 }, (_, i) => asBless2(girl({
            id_girl: 200 + i,
            element: i % 2 === 0 ? 'light' : 'nature',
            carac3: 5000,
        }), i));
        expect(strongest([...bless1, ...bless2]).slice(1).filter(g => g.eyeColor === 'F00')).toHaveLength(6);
    });
});

describe('teamCandidates -- leader rule 7 keys', () => {

    function leaderOf(candidates: GirlData[]): GirlData {
        return strongest(candidates)[0];
    }

    it('1: Mythic before Legendary', () => {
        const team = [
            girl({ id_girl: 1, rarity: 'legendary', nb_grades: 5, element: 'light', hairColor: 'FFF' }),
            ...Array.from({ length: 7 }, (_, i) => girl({
                id_girl: 100 + i, rarity: 'mythic', element: 'fire', eyeColor: 'F00',
            })),
        ];
        // Legendary cannot lead while a Mythic is available.
        expect(leaderOf(team).rarity).toBe('mythic');
    });

    it('2: Tier-5 Shield > Stun > Execute > Reflect', () => {
        // Build a flat eyeColor cluster but also include one stone-Shield mythic
        // outside the cluster. Key 2 must beat key 3 (Element-Pair-Match).
        const shield = girl({ id_girl: 1, rarity: 'mythic', element: 'stone', zodiac: 'Bélier', carac3: 4000 });
        const eyeCluster = Array.from({ length: 8 }, (_, i) => girl({
            id_girl: 100 + i, rarity: 'mythic', element: 'darkness', eyeColor: 'F00', carac3: 5000,
        }));
        // The stone Shield must lead (Tier-5 priority 4 > Stun priority 3).
        // Keys: 1 Mythic-Mythic tie, 2 Shield wins.
        expect(leaderOf([shield, ...eyeCluster]).element).toBe('stone');
    });

    it('3: element pair match to the team cluster', () => {
        // Two stone Shields (priority 4): one Bélier-zodiac (matches),
        // one Balance-zodiac. Both have the same caracs_sum. Trait-Match
        // (key 4) must decide; Bélier wins.
        const shieldA = girl({ id_girl: 1, rarity: 'mythic', element: 'stone', zodiac: 'Bélier', carac3: 5000 });
        const shieldB = girl({ id_girl: 2, rarity: 'mythic', element: 'stone', zodiac: 'Balance', carac3: 5000 });
        const beliers = Array.from({ length: 6 }, (_, i) => girl({
            id_girl: 100 + i, rarity: 'mythic', element: 'stone', zodiac: 'Bélier', carac3: 4000,
        }));
        // Cluster forms around zodiac=Bélier (8 vs 1). Both Shields are
        // Element-Pair-Match for stone, so key 3 ties; key 4 decides.
        expect(leaderOf([shieldA, shieldB, ...beliers]).id_girl).toBe(1); // shieldA
    });

    it('4: two equal Stone Shields are both fielded, one of them leads', () => {
        // Cluster is zodiac=Belier (7 of 8 stones). Two Shield mythics
        // with identical caracs_sum: id1 zodiac=Balance, id2 zodiac=Belier.
        //
        // Philosophy B (candidate matrix): the strongest fielded team
        // wins. The flat candidate fields the 7 strongest stones (which
        // includes BOTH shields, since they outscore the weaker fillers)
        // and outscores any cluster-constrained team that has to drop one
        // shield. The old key-4 trait-match leader bias no longer forces a
        // specific girl; the leader is a Stone Mythic Shield. Which of the two equal-stat
        // shields leads is decided by candidate/append order, not by
        // trait-match, so we assert the invariants, not the exact id.
        const shieldBalance = girl({
            id_girl: 1, rarity: 'mythic', element: 'stone',
            zodiac: 'Balance', carac3: 5000,
        });
        const shieldBelier = girl({
            id_girl: 2, rarity: 'mythic', element: 'stone',
            zodiac: 'Bélier', carac3: 5000,
        });
        const filler = Array.from({ length: 6 }, (_, i) => girl({
            id_girl: 100 + i, rarity: 'mythic', element: 'stone',
            zodiac: 'Bélier', carac3: 3000 - i,
        }));
        const team = ids(strongest([shieldBalance, shieldBelier, ...filler]));
        expect([1, 2]).toContain(team[0]);
        expect(team).toContain(1);
        expect(team).toContain(2);
    });

    it('5: blessed before unblessed', () => {
        // Two Mythic Stone Shield mythics with identical caracs_sum and
        // identical zodiac=Bélier. blessedOne carries a residual blessing
        // multiplier (>1), unblessedTie does not. Keys 1-4 tie, key 5
        // decides; blessedOne wins.
        //
        // Filler carries the same blessing percent on a noise zodiac, so
        // detectActiveBlessings cannot anchor a (zodiac=Bélier, +40) bless;
        // no candidate pool produces 7 girls and the run lands on the
        // default pool, which exposes the leader contest cleanly.
        const blessedOne = setBlessing(girl({
            id_girl: 1, rarity: 'mythic', element: 'stone',
            zodiac: 'Bélier', carac3: 5000,
        }), [40]);
        const NOISE = ['z1', 'z2', 'z3', 'z4', 'z5', 'z6'];
        const otherBlessed = Array.from({ length: 6 }, (_, i) => setBlessing(girl({
            id_girl: 100 + i, rarity: 'mythic', element: 'stone',
            zodiac: NOISE[i % NOISE.length], carac3: 5000,
        }), [40]));
        const unblessedTie = girl({
            id_girl: 2, rarity: 'mythic', element: 'stone',
            zodiac: 'Bélier', carac3: 5000,
        });
        expect(leaderOf([blessedOne, unblessedTie, ...otherBlessed]).id_girl).toBe(1);
    });

    it('6: caracs_sum descending', () => {
        // Both Mythic Stone Shield, both Bélier, both unblessed -> caracs_sum decides.
        const stronger = girl({
            id_girl: 1, rarity: 'mythic', element: 'stone',
            class: 3, zodiac: 'Bélier', carac1: 8000, carac2: 8000, carac3: 8000,
        });
        const weaker = girl({
            id_girl: 2, rarity: 'mythic', element: 'stone',
            class: 3, zodiac: 'Bélier', carac1: 4000, carac2: 4000, carac3: 4000,
        });
        const filler = Array.from({ length: 6 }, (_, i) => girl({
            id_girl: 100 + i, rarity: 'mythic', element: 'stone',
            zodiac: 'Bélier', class: 3, carac3: 4000,
        }));
        expect(leaderOf([stronger, weaker, ...filler]).id_girl).toBe(1);
    });

    it('7: higher element coefficient first (final tie-break)', () => {
        // Cluster forms around eyeColor=F00 (6 fire mythics). Stone and
        // Light are both out-of-pair (key 3 fail), both Shield (key 2
        // tie), both unblessed, same caracs. Key 7 (Element-Coeff)
        // decides: stone=1.12 > light=1.00.
        const stoneOut = girl({
            id_girl: 4, rarity: 'mythic', element: 'stone',
            zodiac: 'Capricorne', carac3: 5000,
        });
        const lightOut = girl({
            id_girl: 5, rarity: 'mythic', element: 'light',
            hairColor: 'FFF', carac3: 5000,
        });
        const fillCluster = Array.from({ length: 6 }, (_, i) => girl({
            id_girl: 200 + i, rarity: 'mythic', element: 'fire',
            eyeColor: 'F00', carac3: 5500,
        }));
        expect(leaderOf([stoneOut, lightOut, ...fillCluster]).id_girl).toBe(4);
    });
});

describe('teamCandidates -- positions 2-7 rule sub-cluster ordering', () => {

    it('builds the cluster around the largest sub-group in the cluster element pair', () => {
        // Pool: 5 stone-Bélier + 3 stone-Balance, all mythic.
        // Cluster choice: stone -> zodiac Tier-3 category, sub-group
        // Bélier wins on size.
        const beliers = Array.from({ length: 5 }, (_, i) => girl({
            id_girl: 100 + i, rarity: 'mythic', element: 'stone',
            class: 3, zodiac: 'Bélier', carac3: 5000,
        }));
        const balances = Array.from({ length: 3 }, (_, i) => girl({
            id_girl: 200 + i, rarity: 'mythic', element: 'stone',
            class: 3, zodiac: 'Balance', carac3: 4000,
        }));
        const team = strongest([...beliers, ...balances]);
        expect(team[0].zodiac).toBe('Bélier');
        // 5 Béliers in the eligible pool. Leader is one of them (key 4
        // trait match), so positions 2-7 contain the remaining 4 Béliers
        // plus 2 Balance fillers from the next-largest sub-group.
        const beliersInTeam = team.slice(1).filter(g => g.zodiac === 'Bélier').length;
        expect(beliersInTeam).toBe(4);
        const balancesInTeam = team.slice(1).filter(g => g.zodiac === 'Balance').length;
        expect(balancesInTeam).toBe(2);
    });
});

describe('teamCandidates -- leader from eligible pool', () => {

    it('picks a Mythic Shield from outside the bless pool when the bless pool has none', () => {
        // Bless 2 (element nature +20%, hair=FF0 cluster) -- 6 strong
        // nature legendaries with hair=FF0, no Mythic Shield among them.
        const blessPool = [
            // Pos 2-7 candidates
            ...Array.from({ length: 6 }, (_, i) => setBlessing(girl({
                id_girl: 200 + i,
                element: 'nature',
                rarity: 'legendary',
                nb_grades: 5,
                hairColor: 'FF0',
                eyeColor: 'XYZ',
                zodiac: 'BalanceX',
                carac3: 5000 - i,
                class: 1,
            }), [20])),
            // One nature Mythic Reflect inside the bless pool. Without
            // the fix she'd win as leader (Mythic, blessed, +20%).
            setBlessing(girl({
                id_girl: 300,
                element: 'nature',
                rarity: 'mythic',
                hairColor: 'FF0',
                eyeColor: 'F90',
                zodiac: 'NatureX',
                carac3: 5500,
                class: 3,
            }), [20]),
        ];
        // Mythic Light Shield in the eligible pool but NOT in the bless
        // pool (no [20] bless). She has hair=FF0 -> matches the cluster.
        const lightShield = girl({
            id_girl: 1,
            element: 'light',
            rarity: 'mythic',
            hairColor: 'FF0',
            eyeColor: 'A55',
            zodiac: 'CancerX',
            carac3: 4000,
            class: 3,
        });

        // Leader must be the light Mythic Shield from outside the bless pool.
        expect(strongest([lightShield, ...blessPool])[0].id_girl).toBe(1);
    });

    it('falls back to a Mythic Shield without trait match when no matching Shield exists', () => {
        // Bless pool of 6 nature legendaries with hair=FF0 + 1 nature
        // Mythic Reflect. Eligible pool also has a stone Mythic Shield
        // but with zodiac=Belier (no hairColor at all -- her trait is
        // zodiac, which does not match the hairColor cluster).
        const blessPool = [
            ...Array.from({ length: 6 }, (_, i) => setBlessing(girl({
                id_girl: 200 + i,
                element: 'nature',
                rarity: 'legendary',
                nb_grades: 5,
                hairColor: 'FF0',
                eyeColor: 'XYZ',
                zodiac: 'BalanceX',
                carac3: 5000 - i,
                class: 1,
            }), [20])),
            setBlessing(girl({
                id_girl: 300,
                element: 'nature',
                rarity: 'mythic',
                hairColor: 'FF0',
                carac3: 5500,
                class: 3,
            }), [20]),
        ];
        const stoneShield = girl({
            id_girl: 1,
            element: 'stone',
            rarity: 'mythic',
            zodiac: 'Belier',
            hairColor: 'XXX',
            carac3: 4000,
            class: 3,
        });

        // No Mythic Shield with trait-match exists. The leader is the
        // stone Mythic Shield even though her trait does not match.
        // Tier-5 priority (Shield) trumps trait match.
        expect(strongest([stoneShield, ...blessPool])[0].id_girl).toBe(1);
    });
});

describe('teamCandidates -- candidate list for the game-side ranking', () => {

    // A pool where the strongest seven girls are spread over many elements,
    // so no stat-sum candidate ever stacks an element -- exactly the case
    // where the theme candidates are the only ones that can win a fight.
    function spreadPool(): GirlData[] {
        const elements: ElementType[] = ['stone', 'darkness', 'nature', 'fire', 'psychic', 'light', 'water', 'sun'];
        const pool: GirlData[] = [];
        let id = 1;
        // Elements cycle while the stats fall, so the seven strongest girls
        // are seven different elements: the stat-sum pick cannot stack.
        for (let round = 0; round < 4; round++) {
            for (const element of elements) {
                const stat = 5000 - pool.length * 10;
                pool.push(girl({
                    id_girl: id++,
                    element,
                    rarity: round === 0 ? 'mythic' : 'legendary',
                    nb_grades: 5,
                    graded: 5,
                    carac1: stat,
                    carac2: stat,
                    carac3: stat,
                }));
            }
        }
        return pool;
    }

    /** How many girls of the most frequent element the team holds. */
    function largestStack(team: GirlData[]): number {
        return Math.max(...team.map(g => team.filter(o => o.element === g.element).length));
    }

    it('returns the stat-sum winner first: the seven strongest, led by the stone Shield', () => {
        expect(ids(strongest(spreadPool()))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    });

    it('offers candidates that stack an element the stat-sum pick does not', () => {
        const [first, ...others] = buildTeamCandidates(spreadPool());
        // Precondition: the stat-sum winner really is unstacked.
        expect(largestStack(first)).toBe(1);
        expect(others.filter(team => largestStack(team) >= 3).length).toBeGreaterThan(0);
    });

    it('keeps every candidate a full team with the same leader rule', () => {
        for (const team of buildTeamCandidates(spreadPool())) {
            expect(new Set(ids(team)).size).toBe(7);
            expect(team).toHaveLength(7);
            expect(team[0].rarity).toBe('mythic');
        }
    });

    it('never returns two candidates with the same roster', () => {
        const list = buildTeamCandidates(spreadPool());
        const keys = list.map(team => ids(team).sort((a, b) => a - b).join(','));
        expect(new Set(keys).size).toBe(keys.length);
    });

    it('drops candidates that are more than 10% below the best stat sum', () => {
        // Seven stones of 10000 (one Mythic Shield), three fires of `fire`.
        // Three fires in the team: 4 * 10000 + 3 * fire against 70000.
        const pool = (fire: number) => [
            ...Array.from({ length: 7 }, (_, i) => girl({
                id_girl: i + 1, element: 'stone', zodiac: 'Belier', rarity: i === 0 ? 'mythic' : 'legendary',
                carac1: 4000, carac2: 3000, carac3: 3000,
            })),
            ...Array.from({ length: 3 }, (_, i) => girl({
                id_girl: 11 + i, element: 'fire', rarity: 'legendary',
                carac1: fire - 2000, carac2: 1000, carac3: 1000,
            })),
        ];
        // 40000 + 24000 = 64000, 8.6% below: kept.
        expect(buildTeamCandidates(pool(8000)).map(ids))
            .toEqual([[1, 2, 3, 4, 5, 6, 7], [1, 11, 12, 13, 2, 3, 4]]);
        // 40000 + 21000 = 61000, 12.9% below: dropped.
        expect(buildTeamCandidates(pool(7000)).map(ids))
            .toEqual([[1, 2, 3, 4, 5, 6, 7]]);
    });

    it('hands out at most eight candidates', () => {
        // Eight elements with a stack of three each, plus the stat-sum pick.
        expect(buildTeamCandidates(spreadPool())).toHaveLength(8);
    });
});
