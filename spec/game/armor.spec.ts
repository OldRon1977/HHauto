import { parseArmorItem } from "../../src/game/armor";
import { girlArmor, stockLegendary, stockMythic, wornMythic } from "../testHelpers/ArmorData";

describe('parseArmorItem', () => {
    it('maps an inventory entry', () => {
        const item = parseArmorItem(stockMythic)!;
        expect(item.slot).toBe(4);
        expect(item.rarity).toBe('mythic');
        expect(item.equipped).toBe(false);
        expect(item.id_member_armor).toBe(12);
        expect(item.id_member_armor_equipped).toBeNull();
        expect(item.classResonance).toEqual({ identifier: '1', resonance: 'ego', bonus: 2 });
        expect(item.themeResonance).toEqual({ identifier: 'water', resonance: 'defense', bonus: 2 });
    });

    // An entry under `equipped_armor` carries id_member_armor_equipped and has
    // no id_member_armor key at all. Sniffing on the field instead of being
    // told drops every worn item.
    it('maps an equipped entry, which has no id_member_armor at all', () => {
        expect('id_member_armor' in wornMythic).toBe(false);

        expect(parseArmorItem(wornMythic)).toBeNull();
        const item = parseArmorItem(wornMythic, true)!;
        expect(item.equipped).toBe(true);
        expect(item.id_member_armor).toBe(11);
        expect(item.slot).toBe(2);
    });

    it('accepts the chance value the game sends as a string', () => {
        expect(typeof stockLegendary.caracs.chance).toBe('string');
        const item = parseArmorItem(stockLegendary)!;
        expect(item.caracs.chance).toBeCloseTo(2500.5);
    });

    // `resonance_bonuses` is not an empty object on a legendary, it is absent.
    it('reads a legendary, which carries no resonance key at all', () => {
        expect('resonance_bonuses' in stockLegendary).toBe(false);
        const item = parseArmorItem(stockLegendary)!;
        expect(item.rarity).toBe('legendary');
        expect(item.classResonance).toBeNull();
        expect(item.themeResonance).toBeNull();
    });

    it('rejects a girl armor entry', () => {
        expect(girlArmor.skin.wearer).toBe('girl');
        expect(parseArmorItem(girlArmor)).toBeNull();
        expect(parseArmorItem(girlArmor, true)).toBeNull();
    });

    it('rejects anything without a hero slot', () => {
        expect(parseArmorItem({ ...stockMythic, skin: { subtype: 9, wearer: 'hero', name: 'x' } })).toBeNull();
        expect(parseArmorItem({ ...stockMythic, skin: {} })).toBeNull();
        expect(parseArmorItem(null)).toBeNull();
        expect(parseArmorItem('nope')).toBeNull();
    });
});
