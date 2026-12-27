// state.ts -- the settings and the stored values of the places of power.

import { logHHAuto } from "../../core/log/log";
import { defineState } from "../../core/state/defineState";
import { booleanType, jsonType, listType, numberType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

/** The next run builds its start list anew after a change of what it starts. */
const startOver = () => {
    clearTimer("minPowerPlacesTime");
    forgetStartList();
};

export const powerPlacesEnabled = defineState({
    key: "Setting_autoPowerPlaces", kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: startOver },
});
export const allPlacesEnabled = defineState({
    key: "Setting_autoPowerPlacesAll", kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: startOver },
});
export const placeFilter = defineState({
    key: "Setting_autoPowerPlacesIndexFilter", kind: "setting", type: listType, default: ["1", "2", "3"],
    menu: { pattern: "[1-9][0-9]{0,1}(;[1-9][0-9]{0,1})*", onNewValue: startOver },
});
export const invertedOrderEnabled = defineState({
    key: "Setting_autoPowerPlacesInverted", kind: "setting", type: booleanType, default: false, menu: {},
});
export const precisionEnabled = defineState({
    key: "Setting_autoPowerPlacesPrecision", kind: "setting", type: booleanType, default: false, menu: {},
});
export const waitForLastEnabled = defineState({
    key: "Setting_autoPowerPlacesWaitMax", kind: "setting", type: booleanType, default: false, menu: {},
});
export const compactViewEnabled = defineState({
    key: "Setting_compactPowerPlace", kind: "setting", type: booleanType, default: false, menu: {},
});

export const placesToStart = defineState({
    key: "Temp_PopToStart",
    kind: "session",
    type: jsonType((value): value is number[] => Array.isArray(value) && value.every((item) => typeof item === "number")),
});
export const targetedPlace = defineState({ key: "Temp_PopTargeted", kind: "session", type: numberType });
export const placesUnableToStart = defineState({ key: "Temp_PopUnableToStart", kind: "session", type: listType });
export const placeCount = defineState({ key: "Temp_Totalpops", kind: "cache", type: numberType });
export const availablePlaces = defineState({ key: "Temp_currentlyAvailablePops", kind: "cache", type: listType });

export function forgetStartList(): void {
    placesUnableToStart.clear();
    placesToStart.clear();
}

export function rememberUnableToStart(popIndex: string | number, message: string): void {
    const unable = placesUnableToStart.read() ?? [];
    logHHAuto(message);
    placesUnableToStart.write([...unable, String(popIndex)]);
}

export function removeFromStartList(index: number | string): void {
    // Callers pass the index as a string, the list holds numbers: compared as
    // they are, the entry would never be removed.
    const indexNum = Number(index);
    placesToStart.write((placesToStart.read() ?? []).filter((place) => place !== indexNum));
}
