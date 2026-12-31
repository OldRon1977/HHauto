// freePulls.ts -- the three free pulls and when they are due.

import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import type { FreePachinkoType } from "../../game/pachinkoPage";

export interface FreePull {
    type: FreePachinkoType;
    /** The name in the log. */
    name: string;
    timer: string;
    /** The config key saying that the game variant has the pachinko. */
    enabledVar: `isEnabled${string}`;
}

/** In the order they are taken. */
export const FREE_PULLS: readonly FreePull[] = [
    { type: "mythic", name: "Mythic", timer: "nextPachinko2Time", enabledVar: "isEnabledMythicPachinko" },
    { type: "great", name: "Great", timer: "nextPachinkoTime", enabledVar: "isEnabledGreatPachinko" },
    { type: "equipment", name: "Equipment", timer: "nextPachinkoEquipTime", enabledVar: "isEnabledEquipmentPachinko" },
];

export function isPullDue(pull: FreePull): boolean {
    return ConfigHelper.getHHScriptVars(pull.enabledVar, false) && checkTimer(pull.timer);
}
