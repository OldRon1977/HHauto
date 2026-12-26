// Regex patterns used for input validation in the HHAuto settings menu.
// Each pattern constrains what the user can enter in a specific settings field
// (e.g., timers, thresholds, booster filters).

import { MYTHIC_LIST_PATTERN } from "../features/boosters/mythicList";
import { BUY_LIST_PATTERN } from "../features/market/buyList";
import { SELL_MAX_ITEMS_PATTERN, SELL_NUMBER_PATTERN } from "../features/market/sellPresets";

const thousandsSeparator = (11111).toLocaleString().replace(/1+/g, '');

export const HHAuto_inputPattern = {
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
    menuExpLevel:"[1-4]?[0-9]?[0-9]",
    minShardsX:"(100|[1-9][0-9]|[0-9])",
    sandalwoodLimit:"(100|[1-9][0-9]|[0-9])"
}