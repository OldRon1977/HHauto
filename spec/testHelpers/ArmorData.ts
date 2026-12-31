// Constructed armor entries in the game's raw shape, for the equipment tests.
// All ids and names are invented. The level 20 mythic values and its resonance
// bonuses follow the game's curve.

/** The raw shape the game serves under equipped_armor / player_inventory.armor.
 *  Optional where the game itself is optional: a worn entry has no
 *  id_member_armor, a legendary has no resonance_bonuses key. */
export interface RawArmor {
    id_member_armor?: number;
    id_member_armor_equipped?: number;
    level: number;
    skin: { identifier: string; subtype: number; wearer: string; name: string };
    item: { rarity: string };
    caracs: {
        carac1: number; carac2: number; carac3: number;
        endurance: number; chance: number | string;
    };
    resonance_bonuses?: {
        class?: { identifier: string; resonance: string; bonus: number };
        /** The identifier is null for the balanced theme. */
        theme?: { identifier: string | null; resonance: string; bonus: number };
    };
}

/** Girl equipment shares the inventory, but carries no hero id at all. */
export interface RawGirlArmor {
    id_girl_armor_equipped: number;
    id_girl_item_armor: number;
    level: number;
    skin: { identifier: string; subtype: number; wearer: string; name: string };
    caracs: { carac1: number; carac2: number; carac3: number };
}

/** An entry under equipped_armor: id_member_armor_equipped, and no
 *  id_member_armor key. */
export const wornMythic: RawArmor = {
    id_member_armor_equipped: 11,
    level: 20,
    skin: { identifier: 'TEST1', subtype: 2, wearer: 'hero', name: 'Worn mythic' },
    item: { rarity: 'mythic' },
    caracs: { carac1: 4000, carac2: 4000, carac3: 4000, endurance: 4000, chance: 5000 },
    resonance_bonuses: {
        class: { identifier: '3', resonance: 'damage', bonus: 2 },
        theme: { identifier: 'sun', resonance: 'chance', bonus: 4 },
    },
};

export const stockMythic: RawArmor = {
    id_member_armor: 12,
    level: 20,
    skin: { identifier: 'TEST2', subtype: 4, wearer: 'hero', name: 'Stocked mythic' },
    item: { rarity: 'mythic' },
    caracs: { carac1: 4000, carac2: 4000, carac3: 4000, endurance: 4000, chance: 5000 },
    resonance_bonuses: {
        class: { identifier: '1', resonance: 'ego', bonus: 2 },
        theme: { identifier: 'water', resonance: 'defense', bonus: 2 },
    },
};

/** The game sends chance as a string here, and leaves resonance_bonuses out
 *  instead of sending an empty object. */
export const stockLegendary: RawArmor = {
    id_member_armor: 13,
    level: 400,
    skin: { identifier: 'TEST3', subtype: 5, wearer: 'hero', name: 'Stocked legendary' },
    item: { rarity: 'legendary' },
    caracs: { carac1: 2100, carac2: 2200, carac3: 2300, endurance: 2400, chance: '2500.50' },
};

export const girlArmor: RawGirlArmor = {
    id_girl_armor_equipped: 14,
    id_girl_item_armor: 15,
    level: 10,
    skin: { identifier: 'TEST4', subtype: 3, wearer: 'girl', name: 'Girl armor' },
    caracs: { carac1: 300, carac2: 300, carac3: 300 },
};
