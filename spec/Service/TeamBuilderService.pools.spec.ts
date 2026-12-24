// Team builder tests over constructed girl pools.
//
// Each pool sets up one blessing week. The expected teams follow from the
// builder rules; the arithmetic is written next to each pool as
// base * blessing factor = stat sum.
//
//   - Leader: Mythic before Legendary, then Shield (light, stone) > Stun >
//     Execute > Reflect, cluster match, blessed before unblessed, stat sum.
//   - Winner: the highest stat sum among the candidates; within 2% of it the
//     higher Tier-5 leader skill decides.

import { TeamBuilderService } from '../../src/Service/TeamBuilderService';
import { BlessingService } from '../../src/Service/BlessingService';
import { ElementType, GirlData, RarityType } from '../../src/Service/TeamScoringService';
import { BlessingRule, buildPool, PoolGirl } from '../testHelpers/GirlPool';

const BELIER = '\u2648\ufe0e B\u00e9lier';
const TAUREAU = '\u2649\ufe0e Taureau';
const LION = '\u264c\ufe0e Lion';
const VIERGE = '\u264d\ufe0e Vierge';
const BALANCE = '\u264e\ufe0e Balance';
const CAPRICORNE = '\u2651\ufe0e Capricorne';

function girl(
    name: string, element: ElementType, rarity: RarityType,
    eye: string, hair: string, zodiac: string, position: string, base: number,
): PoolGirl {
    return { name, element, rarity, eye, hair, zodiac, position, base };
}

const names = (team: GirlData[]) => team.map(g => g.name);
const build = (girls: GirlData[]) => TeamBuilderService.buildTeam(girls, 1, 0, 1)!;

// Trait-bless week: green hair +40%, red eyes +25%.
//
// Team (leader first, then by stat sum):
//   light-mythic-green-hair      5000 * 1.40 = 7000  (only blessed Mythic Shield)
//   psychic-mythic-green-hair    6000 * 1.40 = 8400
//   darkness-mythic-green-eyes   5800 * 1.40 = 8120
//   fire-green-eyes              5600 * 1.40 = 7840
//   darkness-green-eyes          5500 * 1.40 = 7700
//   water-red-eyes-only          6000 * 1.25 = 7500
//   nature-mythic-green-hair     5200 * 1.40 = 7280
//   total 53840
// The next best girl has 4500 * 1.40 = 6300. light-mythic-unblessed has the
// higher base (5500) than the leader and stays out. The green-hair pool alone
// lacks water-red-eyes-only, so its best team is lower: only the flat team of
// the whole pool reaches 53840. Its darkness/fire girls share eye colour 0F0.
const traitWeek = (): GirlData[] => buildPool([
    girl('light-mythic-green-hair', 'light', 'mythic', '00F', '0F0', TAUREAU, '1', 5000),
    girl('psychic-mythic-green-hair', 'psychic', 'mythic', '000', '0F0', LION, '2', 6000),
    girl('darkness-mythic-green-eyes', 'darkness', 'mythic', '0F0', '0F0', VIERGE, '3', 5800),
    girl('fire-green-eyes', 'fire', 'legendary', '0F0', '0F0', CAPRICORNE, '4', 5600),
    girl('darkness-green-eyes', 'darkness', 'legendary', '0F0', '0F0', BELIER, '5', 5500),
    girl('nature-mythic-green-hair', 'nature', 'mythic', '888', '0F0', BALANCE, '6', 5200),
    girl('darkness-green-eyes-weak', 'darkness', 'legendary', '0F0', '0F0', TAUREAU, '2', 4500),
    girl('fire-blue-eyes-green-hair', 'fire', 'legendary', '00F', '0F0', LION, '3', 4400),
    girl('stone-green-hair', 'stone', 'legendary', '888', '0F0', VIERGE, '4', 4300),
    girl('light-green-hair', 'light', 'legendary', '000', '0F0', CAPRICORNE, '5', 4200),
    girl('nature-green-hair', 'nature', 'legendary', '00F', '0F0', BELIER, '6', 4100),
    girl('water-green-hair', 'water', 'legendary', '888', '0F0', BALANCE, '1', 4000),
    girl('sun-green-hair', 'sun', 'legendary', '000', '0F0', TAUREAU, '3', 3900),
    // 3000 * 1.40 * 1.25 = 5250
    girl('psychic-both-blessings', 'psychic', 'legendary', 'F00', '0F0', LION, '5', 3000),
    girl('water-red-eyes-only', 'water', 'legendary', 'F00', 'FF0', VIERGE, '2', 6000),
    girl('stone-red-eyes-only', 'stone', 'legendary', 'F00', '00F', CAPRICORNE, '3', 4000),
    girl('sun-red-eyes-only', 'sun', 'legendary', 'F00', 'F00', BELIER, '4', 3900),
    girl('fire-mythic-red-eyes-only', 'fire', 'mythic', 'F00', '000', BALANCE, '6', 4000),
    girl('light-mythic-unblessed', 'light', 'mythic', '00F', 'F00', TAUREAU, '1', 5500),
    girl('darkness-unblessed', 'darkness', 'legendary', '0F0', '000', LION, '2', 5000),
    girl('fire-unblessed', 'fire', 'legendary', '00F', 'FF0', VIERGE, '3', 4900),
    girl('water-unblessed', 'water', 'legendary', '888', '00F', CAPRICORNE, '4', 4800),
    girl('sun-unblessed', 'sun', 'legendary', '000', '888', BELIER, '5', 4700),
    girl('stone-unblessed', 'stone', 'legendary', '00F', 'F00', BALANCE, '6', 4600),
    girl('nature-unblessed', 'nature', 'legendary', '888', '000', TAUREAU, '1', 4500),
    girl('psychic-unblessed', 'psychic', 'legendary', '000', 'FF0', LION, '2', 4400),
], [
    { field: 'hair', value: '0F0', percent: 40 },
    { field: 'eye', value: 'F00', percent: 25 },
]);

describe('Trait-bless week (green hair +40%, red eyes +25%)', () => {
    let girls: GirlData[];
    beforeEach(() => { girls = traitWeek(); });

    it('takes the flat team of the whole pool and shows the eye colour cluster', () => {
        const r = build(girls);
        expect(r.poolUsed).toBe('default-flat');
        expect(r.traitCategory).toBe('eyeColor');
        expect(r.traitValue).toBe('0F0');
    });

    it('picks the blessed Mythic Light Shield as leader (Tier-5 priority wins)', () => {
        const r = build(girls);
        expect(r.girls[0].name).toBe('light-mythic-green-hair');
        expect(r.girls[0].element).toBe('light');
        expect(r.girls[0].rarity).toBe('mythic');
    });

    it('fields a fully-blessed team (7/7 carry an active blessing)', () => {
        const r = build(girls);
        const blessed = r.girls.filter(g => BlessingService.getEffectiveMultiplier(g) > 1).length;
        expect(blessed).toBe(7);
    });

    it('fields the seven strongest blessed girls', () => {
        expect(names(build(girls).girls)).toEqual([
            'light-mythic-green-hair',
            'psychic-mythic-green-hair',
            'darkness-mythic-green-eyes',
            'fire-green-eyes',
            'darkness-green-eyes',
            'water-red-eyes-only',
            'nature-mythic-green-hair',
        ]);
    });
});

// Element-bless week: stone +40%.
//
// Team (leader first, then by stat sum):
//   stone-mythic-belier          4500 * 1.40 = 6300  (only Mythic Shield)
//   stone-belier-1               6000 * 1.40 = 8400
//   stone-lion-1                 5800 * 1.40 = 8120
//   stone-belier-2               5600 * 1.40 = 7840
//   stone-lion-2                 5400 * 1.40 = 7560
//   stone-belier-3               5200 * 1.40 = 7280
//   stone-belier-4               5000 * 1.40 = 7000
//   total 52500
// Every other girl has at most 6600, so no mixed team reaches that.
// sun-mythic-unblessed (6600) outweighs the leader but is no Shield.
// Filling with B\u00e9lier first gives 6300 + 8400 + 7840 + 7280 + 7000 +
// 5600 (4000 * 1.40) + 5460 (3900 * 1.40) = 47880, so the flat team wins.
const elementWeek = (): GirlData[] => buildPool([
    girl('stone-mythic-belier', 'stone', 'mythic', '00F', 'FF0', BELIER, '1', 4500),
    girl('stone-belier-1', 'stone', 'legendary', '0F0', 'F00', BELIER, '2', 6000),
    girl('stone-lion-1', 'stone', 'legendary', '888', '000', LION, '3', 5800),
    girl('stone-belier-2', 'stone', 'legendary', '000', '888', BELIER, '4', 5600),
    girl('stone-lion-2', 'stone', 'legendary', '00F', 'FF0', LION, '1', 5400),
    girl('stone-belier-3', 'stone', 'legendary', '0F0', 'F00', BELIER, '2', 5200),
    girl('stone-belier-4', 'stone', 'legendary', '888', '000', BELIER, '3', 5000),
    girl('stone-belier-5', 'stone', 'legendary', '000', '888', BELIER, '4', 4000),
    girl('stone-belier-6', 'stone', 'legendary', '00F', 'FF0', BELIER, '5', 3900),
    girl('stone-lion-3', 'stone', 'legendary', '0F0', 'F00', LION, '6', 3700),
    girl('sun-mythic-unblessed', 'sun', 'mythic', '888', '000', VIERGE, '1', 6600),
    girl('psychic-belier-1', 'psychic', 'legendary', '000', '888', BELIER, '2', 6500),
    girl('psychic-belier-2', 'psychic', 'legendary', '00F', 'FF0', BELIER, '3', 4800),
    girl('darkness-1', 'darkness', 'legendary', '0F0', 'F00', TAUREAU, '4', 6400),
    girl('darkness-2', 'darkness', 'legendary', '888', '000', CAPRICORNE, '5', 5100),
    girl('fire-1', 'fire', 'legendary', '000', '888', BALANCE, '6', 6200),
    girl('fire-2', 'fire', 'legendary', '00F', 'FF0', VIERGE, '1', 4700),
    girl('light-1', 'light', 'legendary', '0F0', 'F00', TAUREAU, '2', 6100),
    girl('nature-1', 'nature', 'legendary', '888', '000', CAPRICORNE, '3', 5900),
    girl('water-1', 'water', 'legendary', '000', '888', BALANCE, '4', 5700),
    girl('water-2', 'water', 'legendary', '00F', 'FF0', VIERGE, '5', 4600),
    girl('sun-1', 'sun', 'legendary', '0F0', 'F00', TAUREAU, '6', 5500),
], [
    { field: 'element', value: 'stone', percent: 40 },
]);

describe('Element-bless week (stone +40%)', () => {
    let girls: GirlData[];
    beforeEach(() => { girls = elementWeek(); });

    it('builds a Mono-Stone team in the bless1 pool', () => {
        const r = build(girls);
        expect(r.poolUsed).toBe('bless1-flat');
        expect(r.girls.filter(g => g.element === 'stone').length).toBe(7);
    });

    it('shows the B\u00e9lier sub-cluster (largest stone zodiac group)', () => {
        const r = build(girls);
        expect(r.traitCategory).toBe('zodiac');
        expect(r.traitValue).toBe(BELIER);
    });

    it('picks a Stone Mythic Shield as leader (Tier-5 Shield, strongest team)', () => {
        const r = build(girls);
        expect(r.girls[0].element).toBe('stone');
        expect(r.girls[0].rarity).toBe('mythic');
        expect(r.leaderTier5.name).toBe('Shield');
    });

    it('fields the seven strongest stones instead of filling with B\u00e9lier first', () => {
        expect(names(build(girls).girls)).toEqual([
            'stone-mythic-belier',
            'stone-belier-1',
            'stone-lion-1',
            'stone-belier-2',
            'stone-lion-2',
            'stone-belier-3',
            'stone-belier-4',
        ]);
    });
});

// Blond week: blond hair (FF0) +40%, zodiac Balance +20%.
//
// Only five darkness/fire girls are blond, all with blue eyes (00F), next to
// unblessed darkness/fire girls with blue eyes and a higher base. Clustering on
// the eye colour therefore has to fill up with an unblessed girl; the team
// must be all blond instead.
//
// Positions 2..7 (by stat sum):
//   water-blond-balance          5500 * 1.40 * 1.20 = 9240
//   darkness-mythic-blond-blue   6000 * 1.40 = 8400
//   nature-mythic-blond          5900 * 1.40 = 8260
//   fire-blond-blue-1            5800 * 1.40 = 8120
//   darkness-blond-blue-1        5600 * 1.40 = 7840
//   fire-blond-blue-2            5400 * 1.40 = 7560
//   sum 49420, with a leader of 4500 * 1.40 = 6300: total 55720
// Eye-colour cluster: 6300 + 8400 + 8120 + 7840 + 7560 + 7000 (5000 * 1.40)
// + 6800 (unblessed) = 52020.
const blondShared: PoolGirl[] = [
    girl('darkness-mythic-blond-blue', 'darkness', 'mythic', '00F', 'FF0', TAUREAU, '1', 6000),
    girl('fire-blond-blue-1', 'fire', 'legendary', '00F', 'FF0', LION, '2', 5800),
    girl('darkness-blond-blue-1', 'darkness', 'legendary', '00F', 'FF0', VIERGE, '3', 5600),
    girl('fire-blond-blue-2', 'fire', 'legendary', '00F', 'FF0', CAPRICORNE, '4', 5400),
    girl('darkness-blond-blue-2', 'darkness', 'legendary', '00F', 'FF0', BELIER, '5', 5000),
    girl('nature-mythic-blond', 'nature', 'mythic', 'F00', 'FF0', TAUREAU, '6', 5900),
    girl('water-blond-balance', 'water', 'legendary', '0F0', 'FF0', BALANCE, '1', 5500),
    girl('psychic-blond', 'psychic', 'legendary', 'F00', 'FF0', LION, '2', 4000),
    girl('sun-blond', 'sun', 'legendary', '000', 'FF0', VIERGE, '3', 3900),
    // Balance only: at most 5000 * 1.20 = 6000.
    girl('sun-balance', 'sun', 'legendary', '888', '000', BALANCE, '4', 5000),
    girl('psychic-balance', 'psychic', 'legendary', '0F0', 'F00', BALANCE, '5', 4900),
    girl('nature-balance', 'nature', 'legendary', '000', '888', BALANCE, '6', 4800),
    girl('darkness-unblessed-blue-1', 'darkness', 'legendary', '00F', '000', CAPRICORNE, '1', 6800),
    girl('fire-unblessed-blue', 'fire', 'legendary', '00F', 'F00', BELIER, '2', 6600),
    girl('darkness-unblessed-blue-2', 'darkness', 'legendary', '00F', '888', TAUREAU, '3', 6400),
    girl('light-unblessed', 'light', 'legendary', '888', '000', LION, '4', 5200),
    girl('stone-unblessed', 'stone', 'legendary', '000', 'F00', VIERGE, '5', 5100),
    girl('water-unblessed', 'water', 'legendary', 'F00', '888', CAPRICORNE, '6', 4700),
    girl('sun-unblessed', 'sun', 'legendary', '0F0', '000', BELIER, '1', 4600),
    girl('nature-unblessed', 'nature', 'legendary', '888', 'F00', TAUREAU, '2', 4500),
];

const blondRules: BlessingRule[] = [
    { field: 'hair', value: 'FF0', percent: 40 },
    { field: 'zodiac', value: BALANCE, percent: 20 },
];

const blondTeam = (leader: string): string[] => [
    leader,
    'water-blond-balance',
    'darkness-mythic-blond-blue',
    'nature-mythic-blond',
    'fire-blond-blue-1',
    'darkness-blond-blue-1',
    'fire-blond-blue-2',
];

describe('Blond week (blond hair +40%, Balance +20%)', () => {
    const cases = [
        {
            label: 'Pool A',
            leader: 'light-mythic-blond',
            own: [
                girl('light-mythic-blond', 'light', 'mythic', 'F00', 'FF0', CAPRICORNE, '4', 4500),
            ],
        },
        {
            // The second Mythic Shield carries Balance only:
            // 4600 * 1.20 = 5520, below the blond stone's 6300.
            label: 'Pool B',
            leader: 'stone-mythic-blond',
            own: [
                girl('stone-mythic-blond', 'stone', 'mythic', 'F00', 'FF0', CAPRICORNE, '4', 4500),
                girl('light-mythic-balance', 'light', 'mythic', '888', '000', BALANCE, '5', 4600),
            ],
        },
    ];

    for (const c of cases) {
        describe(c.label, () => {
            let girls: GirlData[];
            beforeEach(() => { girls = buildPool([...c.own, ...blondShared], blondRules); });

            it('detects the hairColor=FF0 blessing as bless1', () => {
                const b1 = build(girls).activeBlessings[0];
                expect(b1.kind).toBe('hairColor');
                expect(b1.value).toBe('FF0');
            });

            it('builds an all-blond team (7/7 hairColor=FF0) in mode 1', () => {
                const blond = build(girls).girls.filter(g => g.hairColor === 'FF0').length;
                expect(blond).toBe(7);
            });

            it('uses a bless1-derived pool, not the default pool', () => {
                expect(['bless1', 'bless1-flat']).toContain(build(girls).poolUsed);
            });

            it('fields the Mythic Shield and the six strongest blond girls', () => {
                expect(names(build(girls).girls)).toEqual(blondTeam(c.leader));
            });
        });
    }
});
