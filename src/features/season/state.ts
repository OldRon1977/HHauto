// state.ts -- the stored values of collecting the season rewards.

import { defineState } from "../../core/state/defineState";
import { booleanType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const seasonCollectEnabled = defineState({
    key: "Setting_autoSeasonCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(seasonCollectables.key, "menuCollectableText");
            clearTimer("nextSeasonCollectTime");
        },
    },
});

export const seasonCollectAllEnabled = defineState({
    key: "Setting_autoSeasonCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

export const seasonCollectables = defineState({
    key: "Setting_autoSeasonCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});
