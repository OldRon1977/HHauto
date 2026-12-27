// burst.ts -- whether the script may act now, or only looks on.
import { masterEnabled } from "../core/scheduler/autoLoopSwitch";
import { isBurstOngoing, paranoiaEnabled } from "../core/scheduler/paranoiaSwitch";
import { isGameMenuOpen } from "../game/gameMenu";
import { isSettingsMenuOpen } from "../ui/settingsMenu";

/** Switched on, not in a paranoia rest, and the player has neither menu open. */
export function isBurstActive(): boolean {
    if (isSettingsMenuOpen() || isGameMenuOpen()) return false;
    return masterEnabled.read() && (!paranoiaEnabled.read() || isBurstOngoing.read() === true);
}
