// pageSettings.ts -- what the script adds to the pages of the game.
//
// Each switch covers the pages of several features, so none of them owns it:
// app/pageHandlers.ts reads the switch and calls the features.
import { defineState } from "../core/state/defineState";
import { booleanType } from "../core/state/stateTypes";

/** Whether the battle simulation is shown next to an opponent. */
export const powerCalcEnabled = defineState({
    key: "Setting_showCalculatePower",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

/** Whether a page shows the total of the rewards not claimed yet. */
export const rewardsRecapEnabled = defineState({
    key: "Setting_showRewardsRecap",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

/** Whether claimed rewards are hidden on the pages of the passes and events. */
export const hideClaimedEnabled = defineState({
    key: "Setting_AllMaskRewards",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** Whether the objectives of an event get a button to the club champion. */
export const clubChampionButtonEnabled = defineState({
    key: "Setting_showClubButtonInPoa",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

/** Whether the armor tab of the market gets the sell tools and the gear menu. */
export const marketToolsEnabled = defineState({
    key: "Setting_showMarketTools",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});
