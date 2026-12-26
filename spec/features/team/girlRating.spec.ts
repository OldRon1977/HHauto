import { filterEligible, leaderPriority, sumCaracs, tier3Category } from '../../../src/features/team/girlRating';
import type { GirlData, RarityType } from '../../../src/features/team/teamGirl';
import type { ElementType } from '../../../src/game/types/FighterTypes';

let nextId = 1;

function girl(overrides: Partial<GirlData> = {}): GirlData {
    const id = overrides.id_girl ?? nextId++;
    return {
        id_girl: id,
        name: 'Girl_' + id,
        carac1: 1000,
        carac2: 2000,
        carac3: 3000,
        level: 100,
        class: 1,
        element: 'fire' as ElementType,
        rarity: 'mythic' as RarityType,
        graded: 0,
        nb_grades: 5,
        ...overrides,
    };
}

beforeEach(() => { nextId = 1; });

describe('girlRating', () => {

    describe('sumCaracs', () => {
        it('reads carac1+carac2+carac3 directly when caracs sub-object is missing', () => {
            const g = girl({ carac1: 100, carac2: 200, carac3: 300 });
            expect(sumCaracs(g)).toBe(600);
        });

        it('prefers caracs sub-object when both are present (game-authoritative path)', () => {
            const g = girl({
                carac1: 100, carac2: 200, carac3: 300,
                caracs: { carac1: 500, carac2: 600, carac3: 700 },
            });
            expect(sumCaracs(g)).toBe(1800);
        });
    });

    describe('filterEligible', () => {
        it('keeps mythic and 5-star legendary, drops anything else', () => {
            const pool = [
                girl({ id_girl: 1, rarity: 'mythic', nb_grades: 6 }),
                girl({ id_girl: 2, rarity: 'legendary', nb_grades: 5 }),
                girl({ id_girl: 3, rarity: 'legendary', nb_grades: 3 }),
                girl({ id_girl: 4, rarity: 'epic' }),
                girl({ id_girl: 5, rarity: 'common' }),
            ];
            const out = filterEligible(pool);
            expect(out.map(g => g.id_girl).sort()).toEqual([1, 2]);
        });

        it('keeps cross-class girls (the leader rule has no own-class tiebreaker)', () => {
            const pool = [
                girl({ id_girl: 1, rarity: 'mythic', nb_grades: 6, class: 1 }),
                girl({ id_girl: 2, rarity: 'mythic', nb_grades: 6, class: 2 }),
                girl({ id_girl: 3, rarity: 'mythic', nb_grades: 6, class: 3 }),
            ];
            expect(filterEligible(pool)).toHaveLength(3);
        });
    });

    describe('tier3Category', () => {
        it('maps element pairs to their shared trait category', () => {
            expect(tier3Category('darkness')).toBe('eyeColor');
            expect(tier3Category('fire')).toBe('eyeColor');
            expect(tier3Category('light')).toBe('hairColor');
            expect(tier3Category('nature')).toBe('hairColor');
            expect(tier3Category('stone')).toBe('zodiac');
            expect(tier3Category('psychic')).toBe('zodiac');
            expect(tier3Category('water')).toBe('position');
            expect(tier3Category('sun')).toBe('position');
        });
    });

    describe('leaderPriority order Shield > Stun > Execute > Reflect', () => {
        it('returns Shield (priority 4) for light and stone', () => {
            expect(leaderPriority('light')).toBe(4);
            expect(leaderPriority('stone')).toBe(4);
        });
        it('returns Stun (priority 3) for sun and darkness', () => {
            expect(leaderPriority('sun')).toBe(3);
            expect(leaderPriority('darkness')).toBe(3);
        });
        it('returns Execute (priority 2) for fire and water', () => {
            expect(leaderPriority('fire')).toBe(2);
            expect(leaderPriority('water')).toBe(2);
        });
        it('returns Reflect (priority 1) for psychic and nature', () => {
            expect(leaderPriority('psychic')).toBe(1);
            expect(leaderPriority('nature')).toBe(1);
        });
    });

    // elementPower: the removed test wrote the measured constant
    // table from girlRating.ts back at itself. The values are only
    // provable against the running game (spec triage 2026-08).
});