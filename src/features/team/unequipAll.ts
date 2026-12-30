// unequipAll.ts -- "Unequip All": takes the gear off every girl.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { safeReload } from "../../game/PageNavigationService";
import { readFirstTeamGirlId, unequipAllGirls } from "../../game/teamPage";

/** False when the game refuses, and without a girl on position 0: then nothing is sent. */
export async function takeOffAllGear(): Promise<boolean> {
    logHHAuto("Unequip from edit team");
    const girlId = readFirstTeamGirlId();
    if (isNaN(girlId) || girlId < 0) {
        logHHAuto("Error: can't get mandatory girl id, cancel action");
        return false;
    }
    return unequipAllGirls(girlId);
}

/** After a refusal the page stays, with the game's popup that names the reason. */
export async function unequipAll(): Promise<void> {
    if (await takeOffAllGear()) safeReload(randomInterval(200, 500));
}
