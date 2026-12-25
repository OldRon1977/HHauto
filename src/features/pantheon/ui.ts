// ui.ts -- the pantheon row of the status panel.

import type { GetText } from "../../core/feature/defineFeature";
import { ConfigHelper } from "../../game/ConfigHelper";
import { renderEnergyRow } from "../../mechanics/energyRow";
import { isPantheonDailyGoal } from "../../mechanics/pantheonDailyGoal";
import { isBoosterMissing } from "./read";
import { pantheonEnabled, worshipRunThreshold, worshipThreshold } from "./state";

export function renderStatusRow(getText: GetText): string {
    if (!ConfigHelper.getHHScriptVars("isEnabledPantheon", false)) return "";
    if (!pantheonEnabled.read() && !isPantheonDailyGoal()) return "";

    return renderEnergyRow({
        titleId: "autoPantheonTitle",
        energy: "worship",
        timer: "nextPantheonTime",
        threshold: worshipThreshold.read(),
        runThreshold: worshipRunThreshold.read(),
        isBoosterMissing: isBoosterMissing(),
    }, getText);
}
