// feature.ts -- manifest of the team selection. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { refreshBlessings } from "./act";
import { startLevelUpTeam } from "./levelUpTeam";
import { showScrollHint } from "./scrollHint";
import { openStuffTeam } from "./stuffTeam";
import { unequipAll } from "./unequipAll";
import { openUnequipAndUnskill } from "./unequipAndUnskill";

export const team = defineFeature({
    id: "team",
    summary: "Keeps the blessings of the week, which the team selection weighs, and gives a team the grades, levels and skills it needs.",
    onHomePage: refreshBlessings,
    /** On the team list, once per page load. */
    showScrollHint,
    // On the team page, for the team's popup.
    openStuffTeam,
    startLevelUpTeam,
    unequipAll,
    openUnequipAndUnskill,
});
