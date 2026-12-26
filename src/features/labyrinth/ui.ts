// ui.ts -- the labyrinth row of the status panel.

import type { GetText } from "../../core/feature/defineFeature";
import { pInfoRow } from "../../core/pInfoRow";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getTimeLeft } from "../../mechanics/timeLeft";
import { isPausedForDraws } from "./drawPause";
import { labyrinthEnabled } from "./state";

export function renderStatusRow(getText: GetText): string {
    if (!ConfigHelper.getHHScriptVars("isEnabledLabyrinth", false) || !labyrinthEnabled.read()) return "";

    const title = getText("autoLabyrinthTitle");
    const timeLeft = getTimeLeft('nextLabyrinthTime');
    if (!isPausedForDraws()) return pInfoRow(title, timeLeft);
    // Yellow, not the red of the blockers: the rest of the script carries on.
    return pInfoRow(title, `${timeLeft} (${getText("autoLabyrinthDrawPause")})`, { style: 'color:yellow!important;' });
}
