// Tests for the score of a team against the open league opponents. The fights
// run through the real simulation; the fighters are constructed so far apart
// that the outcome is certain. League points of a fight: a win gives 15 plus
// up to 10 for the ego left, a defeat 3 plus up to 10 for the ego taken.

import type { SnapshotOpponent } from '../../../src/mechanics/leagueOpponents';
import { buildHeroFighter, scoreAgainstOpponents } from '../../../src/features/team/leagueScore';
import type { GirlData } from '../../../src/features/team/teamGirl';
import type { ElementType } from '../../../src/game/types/FighterTypes';

const HAREM: Record<ElementType, number> =
    { fire: 0, water: 0, nature: 0, stone: 0, sun: 0, darkness: 0.07, light: 0, psychic: 0 };

const girl = (id: number, element: ElementType): GirlData => ({
    id_girl: id, name: 'G' + id, carac1: 300, carac2: 300, carac3: 300,
    level: 750, element, rarity: 'mythic', graded: 6, nb_grades: 6,
});

const team = [girl(1, 'stone'), girl(2, 'darkness'), girl(3, 'darkness'), girl(4, 'darkness'),
    girl(5, 'sun'), girl(6, 'nature'), girl(7, 'psychic')];

const hero = buildHeroFighter({ ego: 100000, damage: 10000, defense: 1000, chance: 1000 }, team, HAREM);

/** Falls to the first hit and cannot get through the hero's defense. */
const weak = { ego: 100, damage: 100, defense: 0, chance: 1000 };
/** Beats the hero with the first hit and takes no damage. */
const strong = { ego: 100000, damage: 10000000, defense: 10000000, chance: 1000 };

const opponent = (openFights: number, stats: typeof weak): SnapshotOpponent =>
    ({ openFights, player: buildHeroFighter(stats, team, HAREM) });

describe('buildHeroFighter', () => {
    it('sets a theme from three girls of one element and keeps the leader first', () => {
        expect(hero.team.theme_elements).toEqual([{ type: 'darkness' }]);
        expect(hero.team.girls[0].girl.element_data.type).toBe('stone');
        const dark = hero.team.synergies.find(s => s.element.type === 'darkness');
        // three girls at 2 % and the harem's 7 %
        expect(dark?.bonus_multiplier).toBeCloseTo(0.13);
        expect(hero.remaining_ego).toBe(100000);
    });
});

describe('scoreAgainstOpponents', () => {
    it('gives 25 points for a win without a scratch', async () => {
        const s = await scoreAgainstOpponents(hero, [opponent(1, weak)]);
        expect(s.fights).toBe(1);
        expect(s.winChance).toBeCloseTo(1);
        expect(s.points).toBeCloseTo(25);
    });

    it('weighs every opponent by his open fights', async () => {
        const s = await scoreAgainstOpponents(hero, [opponent(3, weak), opponent(1, strong)]);
        expect(s.fights).toBe(4);
        expect(s.winChance).toBeCloseTo(0.75);
        // 3 x 25 + 1 x 3
        expect(s.points).toBeCloseTo(78);
    });

    it('leaves out an opponent fought three times', async () => {
        const s = await scoreAgainstOpponents(hero, [opponent(0, strong), opponent(2, weak)]);
        expect(s.fights).toBe(2);
        expect(s.winChance).toBeCloseTo(1);
    });

    it('gives the same score when it hands the thread back after every fight', async () => {
        const s = await scoreAgainstOpponents(hero, [opponent(3, weak), opponent(1, strong)], 0);
        expect(s.fights).toBe(4);
        expect(s.points).toBeCloseTo(78);
    });

    it('is zero without open fights', async () => {
        expect(await scoreAgainstOpponents(hero, [opponent(0, weak)])).toEqual({ points: 0, winChance: 0, fights: 0 });
    });
});
