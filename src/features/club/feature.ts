// feature.ts -- manifest of the club. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { isClubChampionTabOpen } from "../../game/clubPage";
import { disableFeatureFlag } from "../../game/ConfigHelper";
import { arrangeChampionButtons } from "./act";
import { readIsInClub } from "./read";

export const club = defineFeature({
    id: "club",
    summary: "Switches club champions off without a club and tidies the buttons of their tab on the club page.",
    onStart: () => {
        if (!readIsInClub()) disableFeatureFlag("isEnabledClubChamp");
    },
    onPage: () => {
        if (isClubChampionTabOpen()) arrangeChampionButtons();
    },
});
