// state.ts -- the settings of the ads.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

/** Whether the ads are moved out of the way of the game's buttons. */
export const adsMovedBackEnabled = defineState({
    key: "Setting_showAdsBack",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

export const rewardAdsEnabled = defineState({
    key: "Setting_autoAdsClick",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onSwitchedOn: () => clearTimer("nextAdsTime") },
});
