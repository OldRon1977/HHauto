// feature.ts -- manifest of the tools for a single girl. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { startGirlRun } from "./girlRun";
import { fillAffection, payGradeQuest } from "./grades";
import { continueRun } from "./run";
import { upgradeSkills } from "./skills";
import { openTab } from "./tabs";
import { showSkillButtons } from "./ui";

export const girlPage = defineFeature({
    id: "girlPage",
    summary: "Works on a girl on her own page: raises her levels, grades and skills and puts the best gear of the inventory on her, for one girl, a list of girls or a team.",
    /** On every tick on the girl's page. */
    showSkillButtons,
    /** Once per load of the girl's page: goes on with a run of the harem tools. */
    continueRun,
    /** On the page of the quest of a grade. */
    payGradeQuest,
    /** For the menu of the girl. */
    startGirlRun,
    openTab,
    fillAffection,
    upgradeSkills,
});
