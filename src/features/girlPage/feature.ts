// feature.ts -- manifest of the tools for a single girl. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { continueAwakeningRun } from "./awakeningRun";
import { payGradeQuest } from "./grades";
import { continueRun } from "./run";
import { showMenu, showSkillButtons } from "./ui";

export const girlPage = defineFeature({
    id: "girlPage",
    summary: "Works on a girl on her own page: raises her levels, grades and skills, for one girl, a list of girls or a team.",
    /** Once per load of the girl's page: the menu with which the player starts the tools for her. */
    showMenu,
    /** On every tick on the girl's page. */
    showSkillButtons,
    /** Once per load of the girl's page: goes on with a run of the harem tools. */
    continueRun,
    /** Once per load of the girl's page: goes on with awakening the girls of a team. */
    continueAwakeningRun,
    /** On the page of the quest of a grade. */
    payGradeQuest,
});
