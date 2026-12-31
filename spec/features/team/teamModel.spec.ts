// Tests for the team model. All stats are constructed; the constructed game
// follows the shape in the header of teamModel.ts exactly.

import {
    CalibrationSample, calculateModelCaracs, calculateModelError, calculateModelPower, calculatePowerBreakdown,
    calibrationTeams, fitTeamModel, teamKey, TeamStatModel,
} from '../../../src/features/team/teamModel';
import type { GirlData } from '../../../src/features/team/teamGirl';
import type { ElementType } from '../../../src/game/types/FighterTypes';

const noHarem = (over: Partial<Record<ElementType, number>> = {}): Record<ElementType, number> =>
    ({ fire: 0, water: 0, nature: 0, stone: 0, sun: 0, darkness: 0, light: 0, psychic: 0, ...over });

const girl = (id: number, sum: number): GirlData => ({
    id_girl: id, name: 'G' + id, carac1: sum / 3, carac2: sum / 3, carac3: sum / 3,
    level: 750, element: 'fire', rarity: 'mythic', graded: 6, nb_grades: 6,
});

describe('teamKey', () => {
    it('does not depend on the order of the girls', () => {
        expect(teamKey([30, 4, 100])).toBe('4,30,100');
        expect(teamKey([100, 30, 4])).toBe('4,30,100');
    });
});

describe('calculatePowerBreakdown', () => {
    const model: TeamStatModel = { ego: [50000, 4], damage: [10000, 0.9], defense: [3000, 0.25], chance: [100000, 0] };
    const harem = noHarem();
    const base = { sum: 200000, counts: { light: 2, nature: 3, water: 2 }, tier3: 0.43 };

    it('is zero in every part for the same team', () => {
        expect(calculatePowerBreakdown(model, harem, base, base)).toEqual({ total: 0, stats: 0, elements: 0, tier3: 0 });
    });

    it('puts a change of the stat sum alone into the stats part', () => {
        const b = calculatePowerBreakdown(model, harem, base, { ...base, sum: 210000 });
        // damage 199,000 / 190,000, ego 890,000 / 850,000
        expect(b.stats).toBeCloseTo((199 / 190) * (89 / 85) - 1, 12);
        expect(b.total).toBeCloseTo(b.stats, 12);
        expect(b.elements).toBe(0);
        expect(b.tier3).toBe(0);
    });

    it('names the element part when a water girl gives way to a light one', () => {
        const b = calculatePowerBreakdown(model, harem, base, { ...base, counts: { light: 3, nature: 3, water: 1 } });
        // Only the water share counts: 1.03 / 1.06
        expect(b.elements).toBeCloseTo(1.03 / 1.06 - 1, 12);
        expect(b.total).toBeCloseTo(b.elements, 12);
    });

    it('has parts that multiply to the total: the effective power is a product of the three inputs', () => {
        const to = { sum: 207000, counts: { light: 4, nature: 3 }, tier3: 0.434 };
        const b = calculatePowerBreakdown(model, harem, base, to);
        expect(1 + b.total).toBeCloseTo((1 + b.stats) * (1 + b.elements) * (1 + b.tier3), 12);
    });

    it('agrees with the effective power of the two teams', () => {
        const to = { sum: 190000, counts: { fire: 4, darkness: 3 }, tier3: 0.3 };
        const b = calculatePowerBreakdown(model, harem, base, to);
        const ratio = calculateModelPower(model, to, harem) / calculateModelPower(model, base, harem);
        expect(b.total).toBeCloseTo(ratio - 1, 12);
    });
});

describe('fitTeamModel', () => {
    // Per stat (a + b x sum) x (1 + synergy), damage also x (1 + Tier 3).
    const game = { ego: [300000, 2.5], damage: [60000, 0.3], defense: [30000, 0.15], chance: 100000 } as const;
    const harem = noHarem({ nature: 0.1, darkness: 0.07, light: 0.07, psychic: 0.07 });
    const sample = (sum: number, counts: Partial<Record<ElementType, number>>, tier3: number): CalibrationSample => {
        const syn = (e: ElementType, per: number, cap: number) => 1 + Math.min((counts[e] || 0) * per, cap) + harem[e];
        return {
            sum, counts, tier3,
            caracs: {
                ego: (game.ego[0] + game.ego[1] * sum) * syn('nature', 0.03, 0.21),
                damage: (game.damage[0] + game.damage[1] * sum) * syn('darkness', 0.02, 0.14) * (1 + tier3),
                defense: (game.defense[0] + game.defense[1] * sum) * syn('light', 0.02, 0.14),
                chance: game.chance * syn('psychic', 0.02, 0.14),
            },
        };
    };
    const samples = [
        sample(150000, { nature: 3, fire: 4 }, 0), sample(220000, { darkness: 7 }, 0.04),
        sample(90000, { light: 2, psychic: 2, sun: 3 }, 0.01), sample(180000, { water: 7 }, 0),
    ];

    it('recovers a and b of every stat, with synergy and Tier 3 divided out', () => {
        const model = fitTeamModel(samples, harem)!;
        expect(model.ego[0]).toBeCloseTo(300000, 0);
        expect(model.ego[1]).toBeCloseTo(2.5, 6);
        expect(model.damage[0]).toBeCloseTo(60000, 0);
        expect(model.damage[1]).toBeCloseTo(0.3, 6);
        expect(model.defense[0]).toBeCloseTo(30000, 0);
        expect(model.defense[1]).toBeCloseTo(0.15, 6);
        expect(model.chance).toEqual([expect.closeTo(100000, 0), 0]);
        expect(calculateModelError(model, samples, harem)).toBeLessThan(1e-9);
    });

    it('calculates a team the game did not see', () => {
        const model = fitTeamModel(samples, harem)!;
        const c = calculateModelCaracs(model, 200000, { nature: 4, darkness: 3 }, 0.05, harem);
        // 800,000 x 1.22; 120,000 x 1.13 x 1.05; 60,000 x 1.07; 100,000 x 1.07
        expect(c.ego).toBeCloseTo(976000, 3);
        expect(c.damage).toBeCloseTo(142380, 3);
        expect(c.defense).toBeCloseTo(64200, 3);
        expect(c.chance).toBeCloseTo(107000, 3);
    });

    it('names the largest miss of the model', () => {
        const model = fitTeamModel(samples, harem)!;
        const off = { ...samples[0], caracs: { ...samples[0].caracs, defense: samples[0].caracs.defense / 1.02 } };
        expect(calculateModelError(model, [samples[1], off], harem)).toBeCloseTo(0.02, 9);
    });

    it('refuses a fit without a spread of carac sums', () => {
        expect(fitTeamModel(samples.slice(0, 2), harem)).toBeNull();
        const same = [sample(1000, {}, 0), sample(1000, { fire: 1 }, 0), sample(1000, { water: 1 }, 0)];
        expect(fitTeamModel(same, harem)).toBeNull();
    });
});

describe('calibrationTeams', () => {
    it('gives distinct teams of seven, the strongest and the weakest seven among them', () => {
        const pool = Array.from({ length: 40 }, (_, i) => girl(i + 1, 10000 - i * 100));
        const teams = calibrationTeams(pool);
        expect(teams.length).toBe(10);
        expect(teams.every(t => t.length === 7 && new Set(t).size === 7)).toBe(true);
        expect(new Set(teams.map(teamKey)).size).toBe(teams.length);
        expect(teams[0]).toEqual([1, 2, 3, 4, 5, 6, 7]);
        expect(teams[1]).toEqual([34, 35, 36, 37, 38, 39, 40]);
        expect(calibrationTeams(pool)).toEqual(teams);
    });

    it('needs seven girls', () => {
        expect(calibrationTeams([girl(1, 1), girl(2, 1)])).toEqual([]);
    });
});
