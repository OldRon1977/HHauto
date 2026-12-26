// labels.ts -- the names of the slots and the priority tiers: in English for
// the log, which is what bug reports are read from, and as ids of the
// language files for the popups.

export const SLOT_NAMES: Record<number, string> = {
    1: 'Head', 2: 'Body', 3: 'Legs', 4: 'Flag', 5: 'Pet', 6: 'Weapon',
};

/** What each priority tier (gearTier in decide.ts) means. */
export const TIER_NAMES: Record<number, string> = {
    1: 'mythic, class + theme',
    2: 'mythic, class',
    3: 'mythic, theme',
    4: 'mythic',
    5: 'no capped mythic for this slot',
};

export const SLOT_LABEL_IDS: Record<number, string> = {
    1: 'HHGearSlotHead', 2: 'HHGearSlotBody', 3: 'HHGearSlotLegs',
    4: 'HHGearSlotFlag', 5: 'HHGearSlotPet', 6: 'HHGearSlotWeapon',
};

export const TIER_LABEL_IDS: Record<number, string> = {
    1: 'HHGearTierClassTheme', 2: 'HHGearTierClass', 3: 'HHGearTierTheme',
    4: 'HHGearTierMythic', 5: 'HHGearTierNone',
};
