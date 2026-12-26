// feature.ts -- manifest of the tools for a single girl. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { equipBestGear } from "./gear";

export const girlPage = defineFeature({
    id: "girlPage",
    summary: "Works on a girl on her own page: puts the best gear of the inventory on her.",
    /** On the gear view of the equipment tab, for a team run. */
    equipBestGear,
});
