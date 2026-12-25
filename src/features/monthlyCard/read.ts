// read.ts -- the energy caps of this account, for the activities this game has.

import { ConfigHelper } from "../../game/ConfigHelper";
import { readEnergyCap } from "../../game/HeroHelper";
import type { EnergyName } from "../../game/HeroHelper";

const ENERGY_OF_ACTIVITY: [isEnabledVar: string, energy: EnergyName][] = [
    ["isEnabledTrollBattle", "fight"],
    ["isEnabledSeason", "kiss"],
    ["isEnabledPentaDrill", "drill"],
    ["isEnabledQuest", "quest"],
    ["isEnabledLeagues", "challenge"],
    ["isEnabledPantheon", "worship"],
];

/** One after the other, so that the caps read before a failure are not lost. */
export function* readEnergyCaps(): Generator<{ energy: EnergyName; cap: number }> {
    for (const [isEnabledVar, energy] of ENERGY_OF_ACTIVITY) {
        if (ConfigHelper.getHHScriptVars(isEnabledVar, false)) {
            yield { energy, cap: readEnergyCap(energy) };
        }
    }
}
