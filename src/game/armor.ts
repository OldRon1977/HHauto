// armor.ts -- one piece of the hero's equipment, as the game describes it.
//
// Not the girls' equipment, which shares the inventory shape. Data model and
// measurements: docs/reference/equipment-resonance.md.

/** Which hero stat a resonance bonus lands on. Read per item, never derived
 *  from the axis -- for player items `class` was seen on both `damage` and
 *  `ego`, `theme` on both `defense` and `chance`. */
type ResonanceTarget = 'damage' | 'ego' | 'defense' | 'chance';

export interface ArmorCaracs {
    carac1: number;
    carac2: number;
    carac3: number;
    endurance: number;
    chance: number;
}

export interface ArmorResonance {
    /** class axis: the class number as a string ("1".."3").
     *  theme axis: the element name, or null for Balanced. */
    identifier: string | null;
    resonance: ResonanceTarget;
    /** Percentage points, at the item's current level. */
    bonus: number;
}

export interface ArmorItem {
    /** Inventory id, and what `market_equip_armor` is called with. Changes
     *  every time the item is unequipped -- never cache it across an equip
     *  call, and never look an item up by name.
     *
     *  Measured on the live page: an item in `#equiped` carries *only*
     *  `id_member_armor_equipped` and no `id_member_armor` at all, while an
     *  inventory entry carries only the latter. This field
     *  holds whichever one the source provided and `equipped` says which. The
     *  two id spaces overlap, so the number alone does not name an item. */
    id_member_armor: number;
    /** Set while the item is worn, null in the inventory. */
    id_member_armor_equipped: number | null;
    level: number;
    /** skin.subtype, 1..6. An item only fits its own slot. */
    slot: number;
    /** skin.identifier, e.g. "EA23". Stable across levels and equips, which is
     *  what makes a level-independent identity possible (features/gear/keep.ts). */
    skin: string;
    rarity: string;
    name: string;
    caracs: ArmorCaracs;
    classResonance: ArmorResonance | null;
    themeResonance: ArmorResonance | null;
    equipped: boolean;
}

/** Max level of a mythic player item. */
export const MYTHIC_MAX_LEVEL = 20;

/** The read fields of a raw game object; none of them is checked yet. */
export interface RawArmor {
    id_member_armor?: unknown;
    id_member_armor_equipped?: unknown;
    level?: unknown;
    skin?: { subtype?: unknown; wearer?: unknown; identifier?: unknown; name?: unknown } | null;
    item?: { rarity?: unknown } | null;
    caracs?: { carac1?: unknown; carac2?: unknown; carac3?: unknown; endurance?: unknown; chance?: unknown } | null;
    resonance_bonuses?: { class?: RawResonance | null; theme?: RawResonance | null } | null;
}

interface RawResonance {
    identifier?: unknown;
    resonance?: unknown;
    bonus?: unknown;
}

function toResonance(raw: RawResonance | null | undefined): ArmorResonance | null {
    if (!raw || typeof raw !== 'object') return null;
    const bonus = Number(raw.bonus);
    if (!Number.isFinite(bonus)) return null;
    const identifier = raw.identifier === null || raw.identifier === undefined
        ? null
        : String(raw.identifier);
    return { identifier, resonance: raw.resonance as ResonanceTarget, bonus };
}

/**
 * Map one raw game object onto ArmorItem.
 *
 * `isEquipped` has to be told, not sniffed: the two sources carry disjoint
 * id fields (measured). An item read from `#equiped` has
 * `id_member_armor_equipped` and no `id_member_armor`; an entry from
 * `player_inventory.armor` / `market_get_armor` has it the other way round.
 * Sniffing on the presence of a field silently dropped all six worn items.
 *
 * Returns null for anything that is not a wearable hero armor with a usable
 * slot -- girl equipment shares the inventory shape, and a silent
 * mis-classification here would equip the wrong thing.
 */
export function parseArmorItem(raw: RawArmor | string | null | undefined, isEquipped = false): ArmorItem | null {
    if (!raw || typeof raw !== 'object') return null;
    const slot = Number(raw?.skin?.subtype);
    if (!Number.isInteger(slot) || slot < 1 || slot > 6) return null;
    if (raw?.skin?.wearer && raw.skin.wearer !== 'hero') return null;

    const id = Number(isEquipped ? raw.id_member_armor_equipped : raw.id_member_armor);
    if (!Number.isFinite(id)) return null;

    const c = raw.caracs ?? {};
    const caracs: ArmorCaracs = {
        carac1: Number(c.carac1) || 0,
        carac2: Number(c.carac2) || 0,
        carac3: Number(c.carac3) || 0,
        endurance: Number(c.endurance) || 0,
        chance: Number(c.chance) || 0,
    };

    const res = raw.resonance_bonuses ?? {};
    return {
        id_member_armor: id,
        id_member_armor_equipped: isEquipped ? id : null,
        level: Number(raw.level) || 0,
        slot,
        rarity: String(raw?.item?.rarity ?? ''),
        skin: String(raw?.skin?.identifier ?? ''),
        name: String(raw?.skin?.name ?? ''),
        caracs,
        classResonance: toResonance(res.class),
        themeResonance: toResonance(res.theme),
        equipped: isEquipped,
    };
}
