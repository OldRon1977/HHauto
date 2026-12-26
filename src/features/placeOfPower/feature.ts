// feature.ts -- manifest of the places of power. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { runPlacesOfPower } from "./act";
import { forgetStartList, placesToStart, powerPlacesEnabled } from "./state";
import { addStyles, showPlaceIds } from "./ui";

function isAvailable(): boolean {
    // Standing on the Place of Power page is not an unlock condition, it is a
    // "do not strand here" clause: a run that navigated there has work to
    // finish whatever the gate says.
    const onPowerplacePage = getPage() === ConfigHelper.getHHScriptVars("pagesIDPowerplacemain");
    return isFeatureUnlocked('placeOfPower')
        || (ConfigHelper.getHHScriptVars("isEnabledPowerPlaces", false) && onPowerplacePage);
}

export const placeOfPower = defineFeature({
    id: "placeOfPower",
    summary: "Collects the rewards of the places of power and sends girls to them again.",
    block: {
        id: "handlePlaceOfPower",
        minIntervalMs: 5_000,
        name: "Time to check the places of power.",
        action: "pop",
        isReady: () => isAvailable() && powerPlacesEnabled.read()
            && ((placesToStart.read() ?? []).length > 0 || checkTimer("minPowerPlacesTime")),
        execute: runPlacesOfPower,
    },
    onPage: showPlaceIds,
    addStyles,
    timerRow: {
        labelId: "powerPlacesTitle",
        timer: "minPowerPlacesTime",
        isShown: () => ConfigHelper.getHHScriptVars("isEnabledPowerPlaces", false) && powerPlacesEnabled.read(),
    },
    beforeRest: forgetStartList,
});
