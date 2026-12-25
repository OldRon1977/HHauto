// ui.ts -- the pantheon row of the status panel.

import type { GetText } from "../../core/feature/defineFeature";
import { pInfoRow } from "../../core/pInfoRow";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readEnergy, readEnergyCap } from "../../game/HeroHelper";
import { isPantheonDailyGoal } from "../../mechanics/pantheonDailyGoal";
import { getTimeLeft } from "../../mechanics/timeLeft";
import { isBoosterMissing } from "./read";
import { pantheonEnabled, worshipRunThreshold, worshipThreshold } from "./state";

/** Red while a booster is missing. */
export function renderStatusRow(getText: GetText): string {
    if (!ConfigHelper.getHHScriptVars("isEnabledPantheon", false)) return "";
    if (!pantheonEnabled.read() && !isPantheonDailyGoal()) return "";

    const worship = readEnergy("worship");
    const runThreshold = worshipRunThreshold.read();
    let label = `${getText("autoPantheonTitle")} ${worship}/${readEnergyCap("worship")}`;
    if (runThreshold > 0) label += ` (${worshipThreshold.read()}<${worship}<=${runThreshold})`;
    const value = worship < runThreshold ? getText("waitRunThreshold") : getTimeLeft("nextPantheonTime");
    if (!isBoosterMissing()) return pInfoRow(label, value);

    const boosterText = getText("boostMissing");
    return pInfoRow(`${label} ${boosterText}`, value, { style: "color:red!important;", title: boosterText });
}
