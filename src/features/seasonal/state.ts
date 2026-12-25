// state.ts -- the stored values of the seasonal event.

import { defineState } from "../../core/state/defineState";
import { booleanType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const seasonalCollectEnabled = defineState({
    key: "Setting_autoSeasonalEventCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(seasonalCollectables.key, "menuCollectableText");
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

export const seasonalCollectables = defineState({
    key: "Setting_autoSeasonalEventCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

export const seasonalFreeCardEnabled = defineState({
    key: "Setting_autoSeasonalBuyFreeCard",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: { onNewValue: () => clearTimer("nextSeasonalCardCollectTime") },
});
