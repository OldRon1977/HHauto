// feature.ts -- manifest of the tools for the list of girls. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import { haremToolsEnabled } from "../../mechanics/haremToolRun";
import { openGirlPage, startListRun } from "./act";
import { addExportButton } from "./girlExport";
import { showMissingGirlImages } from "./girlImages";
import { missingGirlImagesEnabled } from "./state";
import { continueTeamRun } from "./teamScrolls";
import { addFillCommands, addGirlPageLink, addRunMenu } from "./ui";

export const haremList = defineFeature({
    id: "haremList",
    summary: "Starts the harem tools for the filtered girls, links to a girl's page, shows the images of missing girls, exports the girls as CSV and gets scrolls back for a team run.",
    /** On every tick on the harem page. */
    showTools: (getText: GetText, getTooltip: GetText, popup: ScriptPopup) => {
        addFillCommands(getText, startListRun);
        if (missingGirlImagesEnabled.read()) showMissingGirlImages();
        if (haremToolsEnabled.read()) {
            addGirlPageLink(getText, getTooltip, openGirlPage);
            addRunMenu(getText, getTooltip, popup, startListRun);
        }
    },
    /** On the pages with the filter of the girls. */
    showExportButton: addExportButton,
    /** On the waifu page and the harem page: the first steps of a team run. */
    continueTeamRun,
});
