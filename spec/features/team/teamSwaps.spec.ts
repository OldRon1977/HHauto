// Tests for the candidates around a pick and the swap search. All girls are
// constructed.

import { buildElementMixes, buildSwapNeighbours, improveBySwaps, pairReplacements } from '../../../src/features/team/teamSwaps';
import { teamKey } from '../../../src/features/team/teamModel';
import type { GirlData } from '../../../src/features/team/teamGirl';
import type { ElementType } from '../../../src/game/types/FighterTypes';

const girl = (id: number, sum: number, element: ElementType = 'fire', extra: Partial<GirlData> = {}): GirlData => ({
    id_girl: id, name: 'G' + id, carac1: sum / 3, carac2: sum / 3, carac3: sum / 3,
    level: 750, element, rarity: 'mythic', graded: 6, nb_grades: 6, ...extra,
});

describe('buildSwapNeighbours', () => {
    const base = [1, 2, 3, 4, 5, 6, 7];
    const pool = [...base.map(id => girl(id, 1000)), girl(8, 900), girl(9, 800), girl(10, 700)];

    it('never touches position 1 (the leader)', () => {
        expect(buildSwapNeighbours(base, pool, 2).every(t => t[0] === 1)).toBe(true);
    });

    it('tries the N strongest girls outside the team on each of positions 2-7', () => {
        const teams = buildSwapNeighbours(base, pool, 2);
        expect(teams).toHaveLength(6 * 2);
        const partners = new Set(teams.map((t, i) => t[1 + Math.floor(i / 2)]));
        expect([...partners].sort()).toEqual([8, 9]);
    });
});

describe('buildElementMixes', () => {
    it('holds every split of positions 2-7 the pool can fill, the leader first', () => {
        const pool = [girl(1, 1000, 'stone'),
            ...[2, 3, 4, 5, 6, 7].map(id => girl(id, 900, 'fire')),
            ...[8, 9, 10, 11, 12, 13].map(id => girl(id, 900, 'darkness'))];
        const teams = buildElementMixes(1, pool);
        // fire 0..6, darkness the rest
        expect(teams).toHaveLength(7);
        expect(teams.every(t => t[0] === 1 && t.length === 7)).toBe(true);
    });

    it('fills each element with its strongest girls', () => {
        const pool = [girl(1, 1000, 'stone'), girl(2, 500, 'fire'), girl(3, 900, 'fire'), girl(4, 800, 'fire'), girl(5, 700, 'fire'),
            girl(6, 900, 'darkness'), girl(7, 850, 'darkness'), girl(8, 600, 'darkness'), girl(9, 100, 'darkness')];
        const keys = buildElementMixes(1, pool).map(teamKey);
        expect(keys).toContain('1,3,4,5,6,7,8');
        expect(keys).not.toContain('1,2,4,5,6,7,8');
    });

    it('reaches two element stacks that outsummed girls of a third element hide', () => {
        const legendary: Partial<GirlData> = { rarity: 'legendary' };
        const pool = [girl(1, 1000, 'stone'),
            girl(2, 1200, 'stone', legendary), girl(3, 1200, 'water', legendary), girl(4, 1200, 'psychic', legendary),
            girl(5, 1000, 'darkness'), girl(6, 1000, 'darkness'), girl(7, 990, 'darkness'),
            girl(8, 1000, 'fire'), girl(9, 1000, 'fire'), girl(10, 1000, 'fire')];
        expect(buildElementMixes(1, pool).map(teamKey)).toContain('1,5,6,7,8,9,10');
        expect(buildSwapNeighbours([1, 2, 3, 4, 5, 6, 8], pool).map(teamKey)).not.toContain('1,5,6,7,8,9,10');
    });

    it('is empty when the pool cannot fill six positions', () => {
        expect(buildElementMixes(1, [girl(1, 1), girl(2, 1), girl(3, 1)])).toEqual([]);
    });
});

describe('improveBySwaps', () => {
    // Girls 1-20 worth their id; a pair bonus for 15 and 16 together that no
    // single-girl ranking sees.
    const value = (ids: number[]) => ids.reduce((s, id) => s + id, 0) + (ids.includes(15) && ids.includes(16) ? 100 : 0);
    const pool = Array.from({ length: 20 }, (_, i) => i + 1);

    it('swaps until no single swap improves the team', async () => {
        const out = await improveBySwaps([1, 2, 3, 4, 5, 6, 7], pool, [1, 2, 3], value);
        // Position 1 only from the leaders; 3 is the best of them.
        expect(out.ids[0]).toBe(3);
        expect(new Set(out.ids.slice(1))).toEqual(new Set([20, 19, 18, 17, 16, 15]));
        // 3 + 105 + the pair bonus
        expect(out.score).toBe(208);
        expect(out.rounds).toBeGreaterThan(0);
    });

    it('finds the same team when it hands the thread back after every swap', async () => {
        const out = await improveBySwaps([1, 2, 3, 4, 5, 6, 7], pool, [1, 2, 3], value, 20, 0);
        expect(out.score).toBe(208);
    });

    it('keeps a team no swap can improve', async () => {
        const start = [3, 20, 19, 18, 17, 16, 15];
        const out = await improveBySwaps(start, pool, [1, 2, 3], value);
        expect(out.ids).toEqual(start);
        expect(out.rounds).toBe(0);
    });

    it('never puts a non-leader in position 1', async () => {
        const out = await improveBySwaps([1, 2, 3, 4, 5, 6, 7], pool, [1], value);
        expect(out.ids[0]).toBe(1);
    });

    it('does not swap for float noise: two girls the game shows alike stay put', async () => {
        const noisy = (ids: number[]) => 3e11 * (ids.includes(9) ? 1 + 5e-8 : 1);
        const start = [1, 2, 3, 4, 5, 6, 7];
        const out = await improveBySwaps(start, [...start, 9], [1], noisy);
        expect(out.ids).toEqual(start);
        expect(out.rounds).toBe(0);
    });

    it('still swaps for one stat point (about 5e-6 of a team)', async () => {
        const better = (ids: number[]) => 3e11 * (ids.includes(9) ? 1 + 5e-6 : 1);
        const out = await improveBySwaps([1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7, 9], [1], better);
        expect(out.ids).toContain(9);
    });
});

describe('pairReplacements', () => {
    const gain = (total: number) => ({ total, stats: total, elements: 0, tier3: 0 });

    it('pairs the new girls with the pushed-out ones for the largest total gain', () => {
        // 8 gains most in place of 2 alone, but 9 needs 2 even more.
        const table: Record<string, number> = { '8>2': 0.05, '8>3': 0.04, '9>2': 0.10, '9>3': 0.01 };
        const pairs = pairReplacements([1, 8, 9, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7], (a, b) => gain(table[`${a}>${b}`]));
        expect(pairs.map(p => [p.inId, p.outId])).toEqual([[8, 3], [9, 2]]);
        expect(pairs[1].gain.total).toBe(0.10);
    });

    it('is empty for the same team', () => {
        expect(pairReplacements([1, 2, 3], [3, 2, 1], () => gain(1))).toEqual([]);
    });

    it('is empty when the hexagons are not a full team', () => {
        expect(pairReplacements([1, 2, 3, 4, 5, 6, 7], [1, 2, 3], () => gain(1))).toEqual([]);
    });
});
