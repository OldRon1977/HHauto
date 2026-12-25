// kobanReserve.ts -- the kobans the player wants to keep whatever is bought.
//
// Declares the setting. config/HHStoredVars.ts loads this file, because the
// market and the troll fights still use it by its key alone.
//
// Whether kobans may be spent at all is not asked here: core/storage reads
// every switch that spends them as off while Setting_spendKobans0 is.

import { defineState } from "../core/state/defineState";
import { numberType } from "../core/state/stateTypes";
import { HeroHelper } from "../game/HeroHelper";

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
