// state.ts -- the settings of buying stat points.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";

// Not the default for a text without a number: the menu stores what is in the
// input at that moment. An emptied field counts as 0, an unreadable one is NaN
// and buys nothing.
const amountType = { ...numberType, parse: Number };

export const statBuyingEnabled = defineState({
    key: "Setting_autoStatsSwitch",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** The money to keep when stat points are bought. */
export const statMoneyReserve = defineState({
    key: "Setting_autoStats",
    kind: "setting",
    type: amountType,
    default: 500000000,
    menu: { hasThousandsSeparators: true },
});
