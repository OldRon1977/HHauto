// feature.ts -- manifest of the gear tools. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { showKeepMarks } from "./keepMarks";
import { recordTeamTheme } from "./theme";
import { showGearMenu } from "./ui";

export const gear = defineFeature({
    id: "gear",
    summary: "Picks, equips and levels the hero's equipment and marks the mythics worth keeping.",
    // The team list. Only reads: the market page has no team data.
    onPage: recordTeamTheme,
    showGearMenu,
    showKeepMarks,
});
