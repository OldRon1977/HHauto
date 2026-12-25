// energyRow.ts -- the row of the status panel for a fighting feature that
// spends an energy.

import type { GetText } from "../core/feature/GetText";
import { pInfoRow } from "../core/pInfoRow";
import { readEnergy, readEnergyCap } from "../game/HeroHelper";
import type { EnergyName } from "../game/HeroHelper";
import { getTimeLeft } from "./timeLeft";

export interface EnergyRowOptions {
    /** The id of the row's title in the language files. */
    titleId: string;
    energy: EnergyName;
    timer: string;
    threshold: number;
    runThreshold: number;
    isBoosterMissing: boolean;
    /** The highest tier the player fights up to, if one is set. */
    maxTier?: number;
}

/** Red while a booster is missing. */
export function renderEnergyRow(options: EnergyRowOptions, getText: GetText): string {
    const { titleId, threshold, runThreshold, maxTier } = options;
    const amount = readEnergy(options.energy);
    let label = `${getText(titleId)} ${amount}/${readEnergyCap(options.energy)}`;
    if (runThreshold > 0) label += ` (${threshold}<${amount}<=${runThreshold})`;
    if (maxTier !== undefined) label += ` [≤T${maxTier}]`;
    let value = amount < runThreshold ? getText("waitRunThreshold") : getTimeLeft(options.timer);
    if (maxTier !== undefined && value === "Time's up!") value += ` (Max Tier ${maxTier})`;
    if (!options.isBoosterMissing) return pInfoRow(label, value);

    const boosterText = getText("boostMissing");
    return pInfoRow(`${label} ${boosterText}`, value, { style: "color:red!important;", title: boosterText });
}
