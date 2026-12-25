// feature.ts -- manifest of the club.
//
// Club features are only offered to a player with a club: without one, club
// champions are switched off for this page load. On the champions tab of the
// club page the buttons are arranged (act.ts).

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
