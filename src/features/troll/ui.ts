// ui.ts -- the rows of the status panel for the troll fights.

import type { GetText } from "../../core/feature/defineFeature";
import { debugEnabled } from "../../core/log/debugMode";
import { pInfoRow } from "../../core/pInfoRow";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readEnergy, readEnergyCap } from "../../game/HeroHelper";
import { canCollectCompetitionActive } from "../../mechanics/contestWait";
import { getTrollName } from "../../mechanics/trolls";
import { fightRunThreshold, fightThreshold, trollBattleEnabled } from "./state";
import { chooseTroll } from "./target";

export function renderStatusRows(getText: GetText): string {
    if (!ConfigHelper.getHHScriptVars("isEnabledTrollBattle", false) || !trollBattleEnabled.read()) return "";

    const amount = readEnergy("fight");
    const runThreshold = fightRunThreshold.read();
    let label = `${getText("autoTrollTitle")} ${amount}/${readEnergyCap("fight")}`;
    if (!canCollectCompetitionActive()) label += " : Wait for contest";
    if (runThreshold > 0) label += ` (${fightThreshold.read()}<${amount}<=${runThreshold})`;
    // The fights have no timer, so there is nothing else to show as the value.
    const rows = pInfoRow(label, amount < runThreshold ? getText("waitRunThreshold") : "");
    return debugEnabled.read() ? rows + renderNextTroll() : rows;
}

function renderNextTroll(): string {
    const troll = chooseTroll({ isPreview: true });
    return pInfoRow(`Next troll: ${getTrollName(troll)} (${troll})`);
}
