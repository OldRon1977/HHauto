// inputPatterns.ts -- what the text fields of the settings menu accept.
//
// It is in app/ because several fields take their pattern from the feature that
// reads the value: written down twice, the field and the runtime drift apart.

import { MYTHIC_LIST_PATTERN } from "../features/boosters/mythicList";
import { BUY_LIST_PATTERN, buyListValidationMessage } from "../features/market/buyList";
import { SELL_MAX_ITEMS_PATTERN, SELL_NUMBER_PATTERN } from "../features/market/sellPresets";
import { monthlyCard } from "../features/monthlyCard/feature";
import type { FieldValidators } from "../ui/menu/fieldChecks";

const thousandsSeparator = (11111).toLocaleString().replace(/1+/g, '');

export const INPUT_PATTERNS = {
    nWith1000sSeparator:"[0-9"+thousandsSeparator+"]+",

    buyCombTimer:"[0-9]+",
    buyMythicCombTimer:"[0-9]+",
    // Defined once in buyList.ts so the field and the runtime cannot drift
    // apart. They did: the hand-written pattern here had a hole at MB10, so the
    // Gem Detector could never be entered (#1844).
    autoBuyBoostersFilter: BUY_LIST_PATTERN,
    autoEquipBoostersSlots:"B[1-4](;B[1-4]){0,3}",
    // Same story as the buy list above: this field and the isValid check on
    // the stored value had drifted to different lengths, so a list of more
    // than five codes was wiped on the next load (#1865).
    autoEquipMythicBooster: MYTHIC_LIST_PATTERN,
    mousePauseTimeout:"[0-9]+",
    safeSecondsForContest:"[0-9]+",
    collectAllTimer:"[1-9][0-9]|[1-9]",
    autoTrollThreshold:"[1]?[0-9]",
    autoTrollRunThreshold:"(20|[1]?[0-9])",
    eventTrollOrder:"([1-2][0-9]|[1-9])(;([1-2][0-9]|[1-9]))*",
    autoBuyTrollNumber:"200|1[0-9][0-9]|[1-9]?[0-9]",
    autoSeasonThreshold:"[0-9]",
    autoSeasonMaxTierNb:"[1-7][0-9]|[1-9]",
    autoSeasonRunThreshold:"10|[0-9]",
    autoPentaDrillThreshold:"[0-9]",
    autoPentaDrillRunThreshold:"10|[0-9]",
    autoPentaDrillDelay:"1[0-9]|20|[3-9]",
    autoPantheonThreshold:"[0-9]",
    autoPantheonRunThreshold:"10|[0-9]",
    bossBangMinTeam:"[1-5]",
    autoQuestThreshold:"[1-9]?[0-9]",
    autoLeaguesThreshold:"1[0-4]|[0-9]",
    autoLeaguesRunThreshold:"1[0-5]|[0-9]",
    autoLeaguesSecurityThreshold:"[0-9]+",
    autoPowerPlacesIndexFilter:"[1-9][0-9]{0,1}(;[1-9][0-9]{0,1})*",
    autoChampsFilter:"[1-6](;[1-6])*",
    autoChampsTeamLoop:"[1-9][0-9]|[1-9]",
    menuSellNumber:SELL_NUMBER_PATTERN,
    menuSellMaxItems:SELL_MAX_ITEMS_PATTERN,
    autoClubChampMax:"[0-9]+",
    minShardsX:"(100|[1-9][0-9]|[0-9])",
    sandalwoodLimit:"(100|[1-9][0-9]|[0-9])"
};

/** The patterns for this player: a monthly card raises the limits of some fields. */
export function readInputPatterns(): typeof INPUT_PATTERNS {
    return { ...INPUT_PATTERNS, ...monthlyCard.readInputPatterns() };
}

/** The fields that need a check a pattern cannot express. */
export const FIELD_VALIDATORS: FieldValidators = {
    autoBuyBoostersFilter: buyListValidationMessage,
};
