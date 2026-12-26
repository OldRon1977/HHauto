// feature.ts -- manifest of the labyrinth. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { ConfigHelper } from "../../game/ConfigHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { showChoice } from "./board";
import { labyrinthEnabled } from "./state";
import { showTeamToolsOnce } from "./teamEditor";

export const labyrinth = defineFeature({
    id: "labyrinth",
    summary: "Walks through the labyrinth and fights there.",
    onPage: showChoice,
    showTeamEditorTools: showTeamToolsOnce,
    leaveBattlePage: () => {
        if (!labyrinthEnabled.read()) return;
        logHHAuto("Go back to Labyrinth after fight.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDLabyrinth"), {}, randomInterval(2000, 4000));
    },
});
