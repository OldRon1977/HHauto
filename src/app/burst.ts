// burst.ts -- whether the script may act now, or only looks on.
import { masterEnabled } from "../core/scheduler/autoLoopSwitch";
import { isBurstOngoing, paranoiaEnabled } from "../core/scheduler/paranoiaSwitch";
import { isGameMenuOpen } from "../game/gameMenu";
import { isSettingsMenuOpen } from "../ui/settingsMenu";

/** Whether the player has the menu of the script or of the game open. */
export function isAnyMenuOpen(): boolean {
    return isSettingsMenuOpen() || isGameMenuOpen();
}

/** Switched on, not in a paranoia rest, and the player has neither menu open. */
export function isBurstActive(): boolean {
    if (isAnyMenuOpen()) return false;
    return masterEnabled.read() && (!paranoiaEnabled.read() || isBurstOngoing.read() === true);
}
