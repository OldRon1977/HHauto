// state.ts -- the stored values of Sultry Mysteries.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const shopRefreshEnabled = defineState({
    key: "Setting_sultryMysteriesEventRefreshShop",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const autoOpenEnabled = defineState({
    key: "Setting_sultryMysteriesAutoOpen",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(rewardsToFind.key, "sultryMysteriesAutoOpenCollectableText", "sultryMysteriesRewardsList");
            clearTimer('eventSultryMysteryAutoOpen');
        },
    },
});

/** Reward types that must be found before a new grid is generated. */
export const rewardsToFind = defineState({
    key: "Setting_sultryMysteriesAutoOpenCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

/** When the page was last reloaded because a square did not open (ms epoch). */
export const staleGridReloadAtMs = defineState({
    key: "Temp_smStaleGridReload",
    kind: "session",
    type: numberType,
});
