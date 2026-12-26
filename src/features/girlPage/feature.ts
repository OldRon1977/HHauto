// feature.ts -- manifest of the tools for a single girl. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { equipBestGear } from "./gear";
import { upgradeSkills } from "./skills";
import { openTab } from "./tabs";
import { showSkillButtons } from "./ui";

export const girlPage = defineFeature({
    id: "girlPage",
    summary: "Works on a girl on her own page: puts the best gear of the inventory on her and raises her skills.",
    /** On every tick on the girl's page. */
    showSkillButtons,
    /** For the runs of the harem tools. */
    openTab,
    /** On the skills tab, for a run of the harem tools. */
    upgradeSkills,
    /** On the gear view of the equipment tab, for a team run. */
    equipBestGear,
});
