// feature.ts -- manifest of the places of power. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { ConfigHelper } from "../../game/ConfigHelper";
import { forgetStartList, powerPlacesEnabled } from "./state";
import { addStyles, showPlaceIds } from "./ui";

export const placeOfPower = defineFeature({
    id: "placeOfPower",
    summary: "Collects the rewards of the places of power and sends girls to them again.",
    onPage: showPlaceIds,
    addStyles,
    timerRow: {
        labelId: "powerPlacesTitle",
        timer: "minPowerPlacesTime",
        isShown: () => ConfigHelper.getHHScriptVars("isEnabledPowerPlaces", false) && powerPlacesEnabled.read(),
    },
    beforeRest: forgetStartList,
});
