// Tests for the effective-power ranking. The teams are constructed; the
// expected values are calculated by hand from the formula in the header of
// effectivePower.ts, the steps stand next to them.

import { computeEffectivePower, countElements, getSynergy } from '../../../src/features/team/effectivePower';
import type { ElementType } from '../../../src/game/types/FighterTypes';

// The harem shares of a fully built harem.
const HAREM: Record<ElementType, number> = {
    darkness: 0.07, light: 0.07, psychic: 0.07, stone: 0.07, sun: 0.07,
    fire: 0.35, nature: 0.10, water: 0.10,
};

describe('synergy shares', () => {

    it('adds the team share per girl on top of the harem share', () => {
        const counts = countElements(['darkness', 'darkness']);
        expect(getSynergy(counts, 'darkness', HAREM)).toBeCloseTo(0.07 + 0.04, 10);
    });

    it('caps the team share at seven girls', () => {
        const counts = countElements(new Array<ElementType>(7).fill('fire'));
        expect(getSynergy(counts, 'fire', HAREM)).toBeCloseTo(0.35 + 0.70, 10);
    });

    it('returns the pure harem share for an element that is not in the team', () => {
        const counts = countElements(['water']);
        expect(getSynergy(counts, 'nature', HAREM)).toBeCloseTo(0.10, 10);
    });
});

describe('effective power', () => {

    it('ranks a third darkness girl above a higher stat sum', () => {
        // Two stone, one fire: crit chance 0.15 + 0.07 + 0.04 = 0.26, crit
        // multiplier 2 + 0.35 + 0.10 = 2.45, expected hit 0.74 + 0.637 = 1.377.
        // 200,000 x 1.377 x 1.07 (sun) x 1,000,000 x 1.10 (water)
        const statSumPick = computeEffectivePower(
            { ego: 1000000, damage: 200000, defense: 60000, chance: 100000 },
            countElements(['stone', 'stone', 'darkness', 'darkness', 'nature', 'fire', 'psychic']), HAREM);
        expect(statSumPick).toBeCloseTo(324145800000, 0);

        // One stone girl less: crit chance 0.24, expected hit 0.76 + 0.588 = 1.348.
        // She brings 5 % damage and costs 1.5 % ego, 5,000 points less in sum.
        // 210,000 x 1.348 x 1.07 x 985,000 x 1.10
        const themePick = computeEffectivePower(
            { ego: 985000, damage: 210000, defense: 60000, chance: 100000 },
            countElements(['stone', 'darkness', 'darkness', 'darkness', 'nature', 'fire', 'psychic']), HAREM);
        expect(themePick).toBeCloseTo(328187382600, 0);
    });

    it('values fire girls through the crit-damage track only', () => {
        const base = { ego: 1000000, damage: 200000, defense: 60000, chance: 100000 };
        // Psychic only moves harmony, which the metric does not use, so it
        // isolates the fire track.
        const noFire = computeEffectivePower(base, countElements(['psychic', 'psychic', 'psychic']), HAREM);
        const withFire = computeEffectivePower(base, countElements(['fire', 'fire', 'fire']), HAREM);
        // Same stats, more crit damage -> higher expected hit, but nowhere
        // near the full +30% the raw synergy number suggests.
        expect(withFire).toBeGreaterThan(noFire);
        expect(withFire / noFire).toBeLessThan(1.3);
    });

    it('is zero when the game returned no stats', () => {
        expect(computeEffectivePower(
            { ego: 0, damage: 0, defense: 0, chance: 0 }, {}, HAREM)).toBe(0);
    });
});
