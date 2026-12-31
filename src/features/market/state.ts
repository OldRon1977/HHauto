// state.ts -- the settings of the visit and the purchases, the presets of the
// sell dialog and what the market page last showed. The offer and the owned
// boosters are in mechanics/boosterInventory.ts.

import { defineState } from "../../core/state/defineState";
import { booleanType, isRecord, jsonType, numberType, textType } from "../../core/state/stateTypes";
import { BUY_LIST_PATTERN, buyListValidationMessage } from "./buyList";

// Not the default for a text without a number: the menu stores what is in the
// input at that moment, and an emptied field counts as 0.
const amountType = { ...numberType, parse: Number };

/** Visit the market for what it shows, whether or not something is bought. */
export const marketUpdateEnabled = defineState({
    key: "Setting_updateMarket",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

export const boosterBuyingEnabled = defineState({
    key: "Setting_autoBuyBoosters",
    kind: "setting",
    type: booleanType,
    default: false,
    isSpending: true,
    menu: {},
});

/**
 * "code:amount" pairs, read by parseBuyList. Kept as the text the player typed:
 * listType would drop what it cannot read, and this list spends kobans.
 */
export const boosterBuyList = defineState({
    key: "Setting_autoBuyBoostersFilter",
    kind: "setting",
    type: { ...textType, valueType: "List" },
    default: "B1:10;B2:10;B3:10;B4:10",
    menu: { pattern: BUY_LIST_PATTERN, findMistake: buyListValidationMessage },
});

export const giftBuyingEnabled = defineState({
    key: "Setting_autoAffW",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** The money to keep when a gift is bought. */
export const giftMoneyReserve = defineState({
    key: "Setting_autoAff",
    kind: "setting",
    type: amountType,
    default: 500000000,
    menu: { hasThousandsSeparators: true },
});

/** The owned affection from which on no gift is bought; 0 for no limit. */
export const maxAffection = defineState({
    key: "Setting_maxAff",
    kind: "setting",
    type: amountType,
    default: 50000,
    menu: { hasThousandsSeparators: true },
});

export const bookBuyingEnabled = defineState({
    key: "Setting_autoExpW",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** The money to keep when a book is bought. */
export const bookMoneyReserve = defineState({
    key: "Setting_autoExp",
    kind: "setting",
    type: amountType,
    default: 500000000,
    menu: { hasThousandsSeparators: true },
});

/** The owned experience from which on no book is bought; 0 for no limit. */
export const maxExperience = defineState({
    key: "Setting_maxExp",
    kind: "setting",
    type: amountType,
    default: 10000,
    menu: { hasThousandsSeparators: true },
});

/**
 * What the sell dialog remembers for the next visit: the amount to load, the
 * amount to sell and the locks, read by toSellPresets (sellPresets.ts). The
 * player's decision, hence a setting in localStorage: it survives "clear temp
 * storage" and is in the settings export.
 */
export const sellPresets = defineState({
    key: "Temp_menuSellPrefs",
    kind: "setting",
    type: jsonType(isRecord),
    default: {},
    storage: "localStorage",
});

/** What all owned gifts give together; undefined until the market was read. */
export const ownedAffection = defineState({ key: "Temp_haveAff", kind: "cache", type: amountType });

/** What all owned books give together; undefined until the market was read. */
export const ownedExperience = defineState({ key: "Temp_haveExp", kind: "cache", type: amountType });

/** The level at the last visit of the market; 0 asks for a new visit. */
export const levelAtVisit = defineState({ key: "Temp_charLevel", kind: "cache", type: numberType });
