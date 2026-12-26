// feature.ts -- manifest of the tools for a single girl. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { awakenAndWait } from "./awakening";
import { equipBestGear } from "./gear";
import { fillAffection, payGradeQuest } from "./grades";
import { raiseAllLevels, raiseToNextAwakening } from "./levels";
import { canMaxOut, maxOut } from "./maxOut";
import { upgradeSkills } from "./skills";
import { openTab } from "./tabs";
import { showSkillButtons } from "./ui";

export const girlPage = defineFeature({
    id: "girlPage",
    summary: "Works on a girl on her own page: raises her levels, grades and skills and puts the best gear of the inventory on her.",
    /** On every tick on the girl's page. */
    showSkillButtons,
    /** For the runs of the harem tools. */
    openTab,
    /** Gifts or books up to her next grade or awakening. */
    canMaxOut,
    maxOut,
    /** Books up to her cap, then the awakening. */
    raiseToNextAwakening,
    awakenAndWait,
    raiseAllLevels,
    /** Gifts for her next grade, and on to its quest. */
    fillAffection,
    /** On the page of that quest. */
    payGradeQuest,
    /** On the skills tab, for a run of the harem tools. */
    upgradeSkills,
    /** On the gear view of the equipment tab, for a team run. */
    equipBestGear,
});
