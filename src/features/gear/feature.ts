// feature.ts -- manifest of the gear tools. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { showKeepMarks } from "./keepMarks";
import { isUpgradePageOpen, workOnUpgradePage } from "./levelItem";
import { previewTeamGear, readGirlInventory } from "./teamGearPreview";
import { recordTeamTheme } from "./theme";
import { showGearMenu } from "./ui";
import { previewGirlUpgrade } from "./upgradePlan";
import { GIRL_RUN, continueRun } from "./upgradeRun";

export const gear = defineFeature({
    id: "gear",
    summary: "Picks, equips and levels the equipment of the hero and the team girls and marks the mythics worth keeping.",
    // The team list. Only reads: the market page has no team data.
    onPage: recordTeamTheme,
    showGearMenu,
    showKeepMarks,
    // On the team page, for the team's popup.
    previewTeamGear,
    readGirlInventory,
    previewGirlUpgrade,
    isUpgradePageOpen,
    workOnUpgradePage,
    /** On the girl page, where the game lands after a girl's item reached level 10. */
    continueGirlUpgrade: (workPause: WorkPauseControl) => { continueRun(GIRL_RUN, workPause); },
});
