// feature.ts -- manifest of the blessing sheet. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { addSheetLinkOnce } from "./ui";

export const blessingSheet = defineFeature({
    id: "blessingSheet",
    summary: "Adds a link to the community's blessing spreadsheet to the blessings popup of the home page.",
    onPage: addSheetLinkOnce,
});
