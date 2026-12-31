// state.ts -- the stored values of Path of Attraction.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";
import { askWhatToCollect, defineCollectList } from "../../mechanics/collectChoice";
import { markEventStale, readRunningEventIds } from "../../mechanics/eventRegistry";

/** The type of its entries in the event list. */
export const PATH_OF_ATTRACTION_TYPE = "poa";

export const pathOfAttractionCollectEnabled = defineState({
    key: "Setting_autoPoACollect",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onSwitchedOn: () => {
            askWhatToCollect(pathOfAttractionCollectables, "menuCollectableText");
            // The event has no collect timer: the page collects on every visit,
            // and the next one can be hours away.
            for (const id of readRunningEventIds(PATH_OF_ATTRACTION_TYPE)) markEventStale(id);
        },
    },
});

export const pathOfAttractionCollectables = defineCollectList("Setting_autoPoACollectablesList");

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
