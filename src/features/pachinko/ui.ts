// ui.ts -- the rows of the free pulls in the status panel.

import type { GetText } from "../../core/feature/defineFeature";
import { pInfoRow } from "../../core/pInfoRow";
import { getTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getTimeLeft } from "../../mechanics/timeLeft";
import { freePachinkoEnabled } from "./state";

const ROWS = [
    { labelId: "pinfoGreatPachinko", timer: "nextPachinkoTime" },
    { labelId: "autoMythicPachinko", timer: "nextPachinko2Time" },
    { labelId: "autoEquipmentPachinko", timer: "nextPachinkoEquipTime" },
];

/** One row for each timer that is set. */
export function renderTimerRows(getText: GetText): string {
    if (!ConfigHelper.getHHScriptVars("isEnabledPachinko", false) || !freePachinkoEnabled.read()) return "";
    return ROWS.filter(({ timer }) => getTimer(timer) !== -1)
        .map(({ labelId, timer }) => pInfoRow(getText(labelId), getTimeLeft(timer)))
        .join("");
}
