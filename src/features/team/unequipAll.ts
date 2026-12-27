// unequipAll.ts -- "Unequip All": takes the gear off every girl.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { safeReload } from "../../game/PageNavigationService";
import { readFirstTeamGirlId, unequipAllGirls } from "../../game/teamPage";

/** Without a girl on position 0 nothing is sent and `onDone` is never called. */
export function takeOffAllGear(onDone: () => void): void {
    logHHAuto("Unequip from edit team");
    const girlId = readFirstTeamGirlId();
    if (isNaN(girlId) || girlId < 0) {
        logHHAuto("Error: can't get mandatory girl id, cancel action");
        return;
    }
    unequipAllGirls(girlId, onDone);
}

export function unequipAll(): void {
    takeOffAllGear(() => { safeReload(randomInterval(200, 500)); });
}
