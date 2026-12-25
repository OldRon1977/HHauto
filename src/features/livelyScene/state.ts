// state.ts -- the stored values of Lively Scene.

import { defineState } from "../../core/state/defineState";
import { booleanType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const livelySceneCollectEnabled = defineState({
    key: "Setting_autoLivelySceneEventCollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(livelySceneCollectables.key, "menuCollectableText");
            clearTimer('nextLivelySceneEventCollectTime');
        },
    },
});

export const livelySceneCollectables = defineState({
    key: "Setting_autoLivelySceneEventCollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

export const livelySceneCollectAllEnabled = defineState({
    key: "Setting_autoLivelySceneEventCollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/**
 * A manual "Collect all" goes on after the reload of each claim. In
 * localStorage, so a sweep started in one tab also carries on in another and
 * after a browser restart; set to "false" when the sweep ends, not deleted.
 */
export const livelySceneManualCollectAll = defineState({
    key: "Temp_lseManualCollectAll",
    kind: "persistent",
    type: booleanType,
    default: false,
});
