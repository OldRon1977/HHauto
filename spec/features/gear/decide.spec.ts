import { fallbackScore, gearTier, planCurrentBest, planPossibleBest } from '../../../src/features/gear/decide';
import {
    activeResonance,
    caracSum,
    classMatches,
    followsKnownCurve,
    projectedResonance,
    themeMatches,
} from '../../../src/features/gear/resonance';
import { type ArmorItem, MYTHIC_MAX_LEVEL, parseArmorItem } from '../../../src/game/armor';
import type { PlayerClass } from '../../../src/game/types/FighterTypes';
import { stockMythic, wornMythic } from '../../testHelpers/ArmorData';

const KNOW_HOW: PlayerClass = 3;

/** Caracs a mythic really has at the given level (measured curve). At level
 *  20 this is 4000/4000/4000/4000/5000 -- the single tuple found on all 576
 *  capped mythic slots across the 99 crawled league players. */
function mythicCaracs(level: number) {
    const caracSum = 6000 + 300 * level;
    return {
        carac1: caracSum / 3,
        carac2: caracSum / 3,
        carac3: caracSum / 3,
        endurance: 2000 + 100 * level,
        chance: 3000 + 100 * level,
    };
}

let nextId = 1;

function mythic(opts: {
    slot: number;
    level: number;
    classId?: string | null;
    themeId?: string | null;
    themeTarget?: 'defense' | 'chance';
    equipped?: boolean;
    name?: string;
}): ArmorItem {
    const level = opts.level;
    // The theme axis pays double on the chance track (measured: 4pp vs 2pp
    // at level 20).
    const themeTarget = opts.themeTarget ?? 'defense';
    return {
        id_member_armor: nextId++,
        id_member_armor_equipped: opts.equipped ? nextId++ : null,
        level,
        slot: opts.slot,
        rarity: 'mythic',
        skin: 'TEST1',
        name: opts.name ?? 'Mythic item',
        caracs: mythicCaracs(level),
        classResonance: opts.classId === undefined ? null : {
            identifier: opts.classId, resonance: 'damage', bonus: 0.1 * level,
        },
        themeResonance: opts.themeId === undefined ? null : {
            identifier: opts.themeId,
            resonance: themeTarget,
            bonus: (themeTarget === 'chance' ? 0.2 : 0.1) * level,
        },
        equipped: opts.equipped === true,
    };
}

/** A legendary at player level. Player items of this rarity carry no
 *  resonance at all -- none of the 12 legendary slots in the league did. */
function legendary(opts: {
    slot: number;
    equipped?: boolean;
    caracs?: Partial<ReturnType<typeof mythicCaracs>>;
    name?: string;
}): ArmorItem {
    return {
        id_member_armor: nextId++,
        id_member_armor_equipped: opts.equipped ? nextId++ : null,
        level: 660,
        slot: opts.slot,
        rarity: 'legendary',
        skin: 'TEST2',
        name: opts.name ?? 'Legendary item',
        caracs: {
            carac1: 3600, carac2: 3600, carac3: 3500,
            endurance: 3500, chance: 4600.5,
            ...opts.caracs,
        },
        classResonance: null,
        themeResonance: null,
        equipped: opts.equipped === true,
    };
}

beforeEach(() => { nextId = 1; });

describe('resonance matching', () => {
    it('matches the class axis against the hero class number as a string', () => {
        const item = mythic({ slot: 1, level: 20, classId: '3', themeId: 'sun' });
        expect(classMatches(item, KNOW_HOW)).toBe(true);
        expect(classMatches(item, 1)).toBe(false);
    });

    it('treats identifier null as the Balanced theme, not as "no theme"', () => {
        const balanced = mythic({ slot: 1, level: 20, classId: '3', themeId: null });
        expect(themeMatches(balanced, 'balanced')).toBe(true);
        expect(themeMatches(balanced, 'sun')).toBe(false);

        const sun = mythic({ slot: 1, level: 20, classId: '3', themeId: 'sun' });
        expect(themeMatches(sun, 'balanced')).toBe(false);
        expect(themeMatches(sun, 'sun')).toBe(true);
    });

    it('sums both axes independently when both match', () => {
        const both = mythic({ slot: 1, level: 20, classId: '3', themeId: 'sun' });
        expect(activeResonance(both, KNOW_HOW, 'sun')).toBeCloseTo(4.0);
        expect(activeResonance(both, KNOW_HOW, 'fire')).toBeCloseTo(2.0);
        expect(activeResonance(both, 1, 'fire')).toBeCloseTo(0);
    });
});

describe('gearTier', () => {
    const capped = (classId?: string, themeId?: string) =>
        mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId, themeId });

    it('orders class+theme, class, theme, bare mythic, then the rest', () => {
        expect(gearTier(capped('3', 'sun'), KNOW_HOW, 'sun', 'current')).toBe(1);
        expect(gearTier(capped('3', 'fire'), KNOW_HOW, 'sun', 'current')).toBe(2);
        expect(gearTier(capped('1', 'sun'), KNOW_HOW, 'sun', 'current')).toBe(3);
        expect(gearTier(capped('1', 'fire'), KNOW_HOW, 'sun', 'current')).toBe(4);
        expect(gearTier(legendary({ slot: 1 }), KNOW_HOW, 'sun', 'current')).toBe(5);
    });

    // The split that keeps "Current Best" honest: today an unlevelled mythic
    // is just a weak item, but it is still the better target.
    it('drops an unlevelled mythic to tier 5 for Current Best only', () => {
        const young = mythic({ slot: 1, level: 3, classId: '3', themeId: 'sun' });
        expect(gearTier(young, KNOW_HOW, 'sun', 'current')).toBe(5);
        expect(gearTier(young, KNOW_HOW, 'sun', 'possible')).toBe(1);
    });
});

describe('fallbackScore', () => {
    it('sends an item with a hole in it to the bottom', () => {
        // The legendary the first stat model picked: 43,301 endurance, zero
        // of everything else.
        const mono = legendary({ slot: 1, caracs: {
            carac1: 0, carac2: 0, carac3: 0, endurance: 43301, chance: 0,
        } });
        const balanced = legendary({ slot: 1 });
        expect(caracSum(mono.caracs)).toBeGreaterThan(caracSum(balanced.caracs));
        expect(fallbackScore(mono.caracs, KNOW_HOW)).toBe(0);
        expect(fallbackScore(balanced.caracs, KNOW_HOW)).toBeGreaterThan(0);
    });

    it('prefers the stronger of two balanced items', () => {
        const big = legendary({ slot: 1, caracs: { carac1: 5000, carac2: 5000, carac3: 5000, endurance: 5000, chance: 5000 } });
        const small = legendary({ slot: 1 });
        expect(fallbackScore(big.caracs, KNOW_HOW))
            .toBeGreaterThan(fallbackScore(small.caracs, KNOW_HOW));
    });
});

describe('fallbackScore as a number', () => {
    // Class 16, off-class 50 + 31 = 81. The three layouts move the class carac
    // to the position the hero class reads it from.
    const layouts: [PlayerClass, { carac1: number; carac2: number; carac3: number }][] = [
        [1, { carac1: 16, carac2: 50, carac3: 31 }],
        [2, { carac1: 50, carac2: 16, carac3: 31 }],
        [3, { carac1: 50, carac2: 31, carac3: 16 }],
    ];

    it.each(layouts)('is the geometric mean of the four axes for class %i', (playerClass, caracs) => {
        // (16 * 81 * 1 * 1) ^ 1/4 = 2 * 3; an axis of 1 is not a hole.
        expect(fallbackScore({ ...caracs, endurance: 1, chance: 1 }, playerClass)).toBeCloseTo(6);
        // (16 * 81 * 16 * 81) ^ 1/4 = 2 * 3 * 2 * 3
        expect(fallbackScore({ ...caracs, endurance: 16, chance: 81 }, playerClass)).toBeCloseTo(36);
    });
});

describe('order inside one tier', () => {
    const flat = (v: number) => ({ carac1: v, carac2: v, carac3: v, endurance: v, chance: v });

    /** Two capped tier-1 mythics with made-up caracs: 4pp on defense, 6pp on
     *  chance. */
    const pair = (onDefenseCaracs: ReturnType<typeof flat>, onChanceCaracs: ReturnType<typeof flat>) => {
        const onDefense = { ...mythic({ slot: 1, level: 20, classId: '3', themeId: 'sun' }), caracs: onDefenseCaracs };
        const onChance = {
            ...mythic({ slot: 1, level: 20, classId: '3', themeId: 'sun', themeTarget: 'chance' }),
            caracs: onChanceCaracs,
        };
        return { onDefense, onChance };
    };

    const winner = (items: ArmorItem[]) => planCurrentBest(items, KNOW_HOW, 'sun').picks[0].chosen;

    function expectWinner(items: ArmorItem[], expected: ArmorItem) {
        expect(winner(items)).toBe(expected);
        expect(winner([...items].reverse())).toBe(expected);
    }

    it('lets the resonance decide between two items that both score zero', () => {
        const { onDefense, onChance } = pair(flat(0), flat(0));
        expectWinner([onDefense, onChance], onChance);
    });

    it('treats stats less than a billionth apart as equal', () => {
        // 1 in 10,000,000,000
        const { onDefense, onChance } = pair(flat(1e10 + 1), flat(1e10));
        expectWinner([onDefense, onChance], onChance);
    });

    it('ranks clearly different stats above the resonance', () => {
        const { onDefense, onChance } = pair(flat(2e10), flat(1e10));
        expectWinner([onDefense, onChance], onDefense);
    });

    it('compares today bonuses for Current Best and capped ones for Possible Best', () => {
        // Level 10 on defense: 2pp today, 4pp capped.
        // Level 6 on chance: 0.6 + 1.2 = 1.8pp today, 6pp capped.
        const better = {
            ...mythic({ slot: 1, level: 10, classId: '3', themeId: 'sun' }),
            caracs: flat(100),
        };
        const later = {
            ...mythic({ slot: 1, level: 6, classId: '3', themeId: 'sun', themeTarget: 'chance' }),
            caracs: flat(100),
        };
        for (const items of [[better, later], [later, better]]) {
            expect(planCurrentBest(items, KNOW_HOW, 'sun').picks[0].chosen).toBe(better);
            expect(planPossibleBest(items, KNOW_HOW, 'sun').picks[0].chosen).toBe(later);
        }
    });
});

describe('what a plan reports', () => {
    it('counts an item for an empty slot against zero', () => {
        const target = mythic({ slot: 6, level: 10, classId: '3', themeId: 'sun' });
        const pick = planPossibleBest([target], KNOW_HOW, 'sun').picks[5];

        expect(pick.slot).toBe(6);
        expect(pick.chosen).toBe(target);
        // 9,000 + 3,000 + 4,000
        expect(pick.caracDelta).toBe(16000);
        expect(pick.resonanceDelta).toBeCloseTo(2);
        expect(pick.projectedResonanceDelta).toBeCloseTo(4);
    });

    it('reports zeros for a slot without any candidate', () => {
        const pick = planPossibleBest([], KNOW_HOW, 'sun').picks[0];
        expect(pick).toEqual({
            slot: 1, chosen: null, current: null, changed: false,
            tier: 0, caracDelta: 0, resonanceDelta: 0,
        });
    });

    it('passes over an item outside the six armor slots', () => {
        const plan = planCurrentBest([legendary({ slot: 7 })], KNOW_HOW, 'sun');
        expect(plan.picks.map(p => p.chosen)).toEqual([null, null, null, null, null, null]);
    });

    it('subtracts the capped resonance of the worn item', () => {
        const worn = mythic({ slot: 1, level: 10, classId: '3', equipped: true });
        const target = mythic({ slot: 1, level: 20, classId: '3', themeId: 'sun' });
        const slot1 = planPossibleBest([worn, target], KNOW_HOW, 'sun').picks[0];
        // 4pp against the 2pp the worn class axis reaches at level 20.
        expect(slot1.projectedResonanceDelta).toBeCloseTo(2);
    });

    it('adds up the resonance of all changes and projects nothing for Current Best', () => {
        const worn = mythic({ slot: 1, level: 20, classId: '3', equipped: true });
        const first = mythic({ slot: 1, level: 20, classId: '3', themeId: 'sun' });
        const second = mythic({ slot: 2, level: 20, classId: '3', themeId: 'sun', themeTarget: 'chance' });
        const plan = planCurrentBest([worn, first, second], KNOW_HOW, 'sun');

        expect(plan.changes).toHaveLength(2);
        // (4 - 2) + (6 - 0)
        expect(plan.totalResonanceDelta).toBeCloseTo(8);
        expect(plan.totalProjectedResonanceDelta).toBeUndefined();
        expect(plan.changes[0].projectedResonanceDelta).toBeUndefined();
    });
});

describe('planCurrentBest', () => {
    // The finding the whole model rests on: 582 of 594 equipped slots in the
    // league are mythic, and the four players wearing legendaries sit at
    // places 49, 60, 80 and 95.
    it('keeps a capped mythic rather than trading it for any legendary', () => {
        const worn = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '3', themeId: 'nature', equipped: true });
        const monoEndurance = legendary({ slot: 1, caracs: {
            carac1: 0, carac2: 0, carac3: 0, endurance: 43301, chance: 0,
        } });
        const balancedLegendary = legendary({ slot: 1 });
        const plan = planCurrentBest([worn, monoEndurance, balancedLegendary], KNOW_HOW, 'nature');
        expect(plan.picks.find(p => p.slot === 1)!.chosen).toBe(worn);
        expect(plan.changes).toHaveLength(0);
    });

    it('walks up the ladder: class+theme beats class beats theme beats bare', () => {
        const bare = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '1', themeId: 'fire', equipped: true });
        const themeOnly = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '1', themeId: 'sun' });
        const classOnly = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '3', themeId: 'fire' });
        const both = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '3', themeId: 'sun' });

        const pick = (items: ArmorItem[]) =>
            planCurrentBest(items, KNOW_HOW, 'sun').picks.find(p => p.slot === 1)!.chosen;
        expect(pick([bare])).toBe(bare);
        expect(pick([bare, themeOnly])).toBe(themeOnly);
        expect(pick([bare, themeOnly, classOnly])).toBe(classOnly);
        expect(pick([bare, themeOnly, classOnly, both])).toBe(both);
    });

    // Two tier-1 items are carac-identical, so the only thing left is how
    // much resonance they carry: 4pp on the chance track against 2pp on
    // defense.
    it('prefers the larger bonus when two items share a tier', () => {
        const onDefense = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '3', themeId: 'sun', themeTarget: 'defense', equipped: true });
        const onChance = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '3', themeId: 'sun', themeTarget: 'chance' });
        const plan = planCurrentBest([onDefense, onChance], KNOW_HOW, 'sun');
        const slot1 = plan.picks.find(p => p.slot === 1)!;
        expect(slot1.chosen).toBe(onChance);
        expect(slot1.tier).toBe(1);
        expect(slot1.caracDelta).toBeCloseTo(0);
        expect(slot1.resonanceDelta).toBeCloseTo(2.0); // 6pp against 4pp
    });

    // Without this an unlevelled mythic would displace a working legendary
    // and leave the player ~40% weaker in that slot for 0.1pp of resonance.
    it('does not put a level-1 mythic over a legendary at player level', () => {
        const worn = legendary({ slot: 1, equipped: true });
        const fresh = mythic({ slot: 1, level: 1, classId: '3', themeId: 'nature' });
        const plan = planCurrentBest([worn, fresh], KNOW_HOW, 'nature');
        expect(plan.picks.find(p => p.slot === 1)!.chosen).toBe(worn);
        expect(plan.changes).toHaveLength(0);
    });

    it('reports one pick per slot and no change for empty slots', () => {
        const plan = planCurrentBest([legendary({ slot: 2, equipped: true })], KNOW_HOW, 'balanced');
        expect(plan.picks).toHaveLength(6);
        expect(plan.changes).toHaveLength(0);
        expect(plan.picks.find(p => p.slot === 5)!.chosen).toBeNull();
    });
});

describe('planPossibleBest', () => {
    it('takes the unlevelled mythic and says what it costs today', () => {
        const worn = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '1', themeId: 'fire', equipped: true });
        const target = mythic({ slot: 1, level: 1, classId: '3', themeId: 'sun' });
        const plan = planPossibleBest([worn, target], KNOW_HOW, 'sun');
        const slot1 = plan.picks.find(p => p.slot === 1)!;

        expect(slot1.chosen).toBe(target);
        expect(slot1.tier).toBe(1);
        // 21,000 carac points today against 11,500.
        expect(slot1.caracDelta).toBeCloseTo(11500 - 21000);
        expect(plan.totalCaracDelta).toBeCloseTo(11500 - 21000);
        // ...and 4pp of resonance once it is levelled.
        expect(slot1.projectedResonanceDelta).toBeCloseTo(4.0);
        expect(plan.totalProjectedResonanceDelta).toBeCloseTo(4.0);
    });

    it('still prefers a capped mythic of the same tier over an unlevelled one', () => {
        const capped = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL, classId: '3', themeId: 'sun' });
        const young = mythic({ slot: 1, level: 2, classId: '3', themeId: 'sun' });
        const plan = planPossibleBest([young, capped], KNOW_HOW, 'sun');
        expect(plan.picks.find(p => p.slot === 1)!.chosen).toBe(capped);
    });

    it('falls back to a legendary when the slot has no mythic at all', () => {
        const leg = legendary({ slot: 1, equipped: true });
        const plan = planPossibleBest([leg], KNOW_HOW, 'sun');
        const slot1 = plan.picks.find(p => p.slot === 1)!;
        expect(slot1.chosen).toBe(leg);
        expect(slot1.tier).toBe(5);
    });
});

describe('projection to max level', () => {
    it('holds only mythics below the cap against the curve', () => {
        expect(followsKnownCurve(legendary({ slot: 1 }))).toBe(true);
        const maxed = mythic({ slot: 1, level: MYTHIC_MAX_LEVEL });
        maxed.caracs.endurance = 99999;
        expect(followsKnownCurve(maxed)).toBe(true);
    });

    // Level 1: 3 * 2100, 2100 and 3100, with 5 % to either side.
    it.each([
        ['the known values', {}, true],
        ['5 % more endurance', { endurance: 2205 }, true],
        ['6 % more endurance', { endurance: 2226 }, false],
        ['6 % less chance', { chance: 2914 }, false],
        ['6 % more of the three class stats', { carac1: 2226, carac2: 2226, carac3: 2226 }, false],
        ['the three class stats spread differently', { carac1: 6300, carac2: 0, carac3: 0 }, true],
    ])('compares a level 1 mythic with the curve: %s', (_, caracs, expected) => {
        const young = mythic({ slot: 1, level: 1 });
        young.caracs = { carac1: 2100, carac2: 2100, carac3: 2100, endurance: 2100, chance: 3100, ...caracs };
        expect(followsKnownCurve(young)).toBe(expected);
    });

    it('marks only the pick off the curve, and only for Possible Best', () => {
        const odd = mythic({ slot: 1, level: 1 });
        odd.caracs.endurance = 4200;
        const items = [odd, mythic({ slot: 2, level: 1 })];
        const isMarked = (picks: { projectionUnreliable?: boolean }[]) => picks.slice(0, 2).map((pick) => pick.projectionUnreliable);
        expect(isMarked(planPossibleBest(items, KNOW_HOW, 'sun').picks)).toEqual([true, false]);
        expect(isMarked(planCurrentBest(items, KNOW_HOW, 'sun').picks)).toEqual([undefined, undefined]);
    });

    it('scales resonance to the cap', () => {
        const young = mythic({ slot: 1, level: 1, classId: '3', themeId: 'sun' });
        expect(activeResonance(young, KNOW_HOW, 'sun')).toBeCloseTo(0.2);
        expect(projectedResonance(young, KNOW_HOW, 'sun')).toBeCloseTo(4.0);
    });
});

describe('a capped mythic through the parser and the projection', () => {
    const capped = { carac1: 4000, carac2: 4000, carac3: 4000, endurance: 4000, chance: 5000 };

    it('parses a level 20 mythic at 21,000 carac points', () => {
        const item = parseArmorItem(wornMythic, true)!;
        expect(item.level).toBe(MYTHIC_MAX_LEVEL);
        expect(item.caracs).toEqual(capped);
        // 3 * 4000 + 4000 + 5000, the figure every tier comparison is scaled against.
        expect(caracSum(item.caracs)).toBe(21000);
    });

    // Resonance grows 0.1 per level. The theme axis pays double where it lands
    // on chance rather than defense, which the tier tie-break depends on.
    it('projects resonance to 2 per axis, 4 on the chance track', () => {
        const onChance = { ...parseArmorItem(wornMythic, true)!, level: 1 };
        expect(projectedResonance(onChance, KNOW_HOW, 'fire')).toBeCloseTo(2);
        expect(projectedResonance(onChance, 1, 'sun')).toBeCloseTo(4);

        const onDefense = { ...parseArmorItem(stockMythic)!, level: 1 };
        expect(projectedResonance(onDefense, KNOW_HOW, 'water')).toBeCloseTo(2);
    });
});
