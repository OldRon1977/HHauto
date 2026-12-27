import { toGirlData } from "../../../src/features/team/teamGirl";
import { availableGirls } from "../../testHelpers/TeamData";

describe('toGirlData -- raw availableGirls -> GirlData', () => {
    const src = availableGirls[0];

    it('maps an entry field for field', () => {
        const g = toGirlData(src);

        expect(g.id_girl).toBe(1);
        expect(g.name).toBe('Girl A');
        expect(g.carac1).toBe(900.5);
        expect(g.carac2).toBe(600);
        expect(g.carac3).toBe(300);
        expect(g.rarity).toBe('mythic');
        expect(g.nb_grades).toBe(6);
        expect(g.element).toBe('water');
        expect(g.hairColor).toBe('F00');
        expect(g.eyeColor).toBe('00F');
        expect(g.zodiac).toBe('♐︎ Sagittarius');
    });

    it('strips the .png the game appends to the position', () => {
        expect(src.position_img).toBe('4.png');
        expect(toGirlData(src).position).toBe('4');
    });

    it('carries the blessing flags across under their per-context names', () => {
        const g = toGirlData(src);
        expect(g.can_be_blessed_league).toBe(true);
        expect(g.can_be_blessed_labyrinth).toBe(false);
        expect(g.blessingBonuses).toEqual({ pvp_v3: { carac1: [40], carac2: [40], carac3: [40] } });
    });

    it('prefers element_data.type over element, falls back to fire', () => {
        // The game sends both; element_data wins because it is the one that
        // follows an element change.
        expect(toGirlData({ ...src, element: 'psychic' }).element)
            .toBe('water');
        expect(toGirlData({ id_girl: 1, element: 'light' }).element).toBe('light');
        expect(toGirlData({ id_girl: 1 }).element).toBe('fire');
    });

    it('defaults missing numerics and rarity safely', () => {
        const g = toGirlData({ id_girl: 7 });
        expect(g.carac1).toBe(0);
        expect(g.level).toBe(1);
        expect(g.graded).toBe(0);
        expect(g.rarity).toBe('common');
        expect(g.caracs).toBeUndefined();
        expect(g.class).toBeUndefined();
        expect(g.position).toBeUndefined();
    });

    it('omits can_be_blessed flags when not boolean', () => {
        const g = toGirlData({ id_girl: 9, can_be_blessed: 'yes' });
        expect('can_be_blessed_league' in g).toBe(false);
    });
});
