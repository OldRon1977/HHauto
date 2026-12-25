// kobanReserve.ts -- whether kobans may be spent, and those the player wants to
// keep whatever is bought.
//
// Declares both settings. config/HHStoredVars.ts loads this file, because
// other files still use them by their keys alone.
//
// canPayAboveReserve does not ask whether kobans may be spent: core/storage
// reads every switch that spends them as off while Setting_spendKobans0 is.

import { defineState } from "../core/state/defineState";
import { booleanType, numberType } from "../core/state/stateTypes";
import { HeroHelper } from "../game/HeroHelper";

export const spendingEnabled = defineState({
    key: "Setting_spendKobans0",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const kobanReserve = defineState({
    key: "Setting_kobanBank",
    kind: "setting",
    // Not the default for a text without a number: the menu stores what is in
    // the input at that moment, and an emptied field counts as 0.
    type: { ...numberType, parse: Number },
    default: 1000000,
    menu: { hasThousandsSeparators: true },
});

/** Whether the reserve stays whole when this is paid. */
export function canPayAboveReserve(price: number): boolean {
    return HeroHelper.getKoban() >= price + kobanReserve.read();
}
