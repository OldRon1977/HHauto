// Builds constructed girl pools for the team builder tests. A pool states each
// girl's traits and her stat sum before blessings; buildPool applies the
// blessing rules the way the game does and returns GirlData. It computes no
// expected value -- the tests carry their own arithmetic.

import type { GirlData, RarityType } from '../../src/features/team/teamGirl';
import type { ElementType } from '../../src/game/types/FighterTypes';

export interface PoolGirl {
    name: string;
    element: ElementType;
    rarity: RarityType;
    eye: string;
    hair: string;
    zodiac: string;
    position: string;
    /** carac1 + carac2 + carac3 before any blessing. */
    base: number;
}

export interface BlessingRule {
    field: 'element' | 'rarity' | 'eye' | 'hair' | 'zodiac' | 'position';
    value: string;
    percent: number;
}

/**
 * Every matching rule multiplies the stat sum by (1 + percent/100) and adds
 * its percent to blessing_bonuses.pvp_v3. The result carries both the
 * camelCase fields of GirlData and the raw game fields, like the girls the
 * team module hands to the builder.
 */
export function buildPool(girls: PoolGirl[], rules: BlessingRule[]): GirlData[] {
    return girls.map((g, index) => {
        const percents = rules.filter(r => g[r.field] === r.value).map(r => r.percent);
        const sum = Math.round(percents.reduce((s, p) => s * (1 + p / 100), g.base));
        const third = Math.floor(sum / 3);
        const caracs = { carac1: third, carac2: third, carac3: sum - 2 * third };
        const blessingBonuses = percents.length > 0
            ? { pvp_v3: { carac1: percents, carac2: percents, carac3: percents } }
            : [];
        const grades = g.rarity === 'mythic' ? 6 : 5;
        const girl = {
            id_girl: index + 1,
            name: g.name,
            rarity: g.rarity,
            element: g.element,
            level: 750,
            graded: grades,
            nb_grades: grades,
            ...caracs,
            caracs,
            eyeColor: g.eye,
            hairColor: g.hair,
            zodiac: g.zodiac,
            position: g.position,
            blessingBonuses,
            eye_color1: g.eye,
            hair_color1: g.hair,
            position_img: g.position + '.png',
            blessing_bonuses: blessingBonuses,
            can_be_blessed: percents.length > 0,
        };
        return girl;
    });
}
