// state.ts -- the stored values of Path of Attraction.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType, stringListType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";
import { askWhatToCollect } from "../../mechanics/collectChoice";

export const pathOfAttractionCollectEnabled = defineState({
    key: "Setting_autoPoACollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(pathOfAttractionCollectables.key, "menuCollectableText");
            clearTimer('nextPoACollectTime');
        },
    },
});

export const pathOfAttractionCollectables = defineState({
    key: "Setting_autoPoACollectablesList",
    kind: "setting",
    type: stringListType,
    default: [],
});

export const pathOfAttractionCollectAllEnabled = defineState({
    key: "Setting_autoPoACollectAll",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/**
 * The manual collect-all of Path of Attraction goes on after each claim's
 * reload. It lives in localStorage, so a sweep started in one tab also carries
 * on in another and after a browser restart; it is set to "false" when the
 * sweep ends, not deleted.
 */
export const pathOfAttractionManualCollectAll = defineState({
    key: "Temp_poaManualCollectAll",
    kind: "persistent",
    type: booleanType,
    default: false,
});

/** The end of the event, in seconds since the epoch. */
export const pathOfAttractionEndDate = defineState({
    key: "Temp_PoAEndDate",
    kind: "cache",
    type: numberType,
    storage: "localStorage",
});
