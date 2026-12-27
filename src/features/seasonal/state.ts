// state.ts -- the stored values of the seasonal event.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect, defineCollectList } from "../../mechanics/collectChoice";

export const seasonalCollectEnabled = defineState({
    key: "Setting_autoSeasonalEventCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(seasonalCollectables, "menuCollectableText");
            clearTimer("nextSeasonalEventCollectTime");
        },
    },
});

export const seasonalCollectAllEnabled = defineState({
    key: "Setting_autoSeasonalEventCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const seasonalCollectables = defineCollectList("Setting_autoSeasonalEventCollectablesList");

export const seasonalFreeCardEnabled = defineState({
    key: "Setting_autoSeasonalBuyFreeCard",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextSeasonalCardCollectTime") },
});
