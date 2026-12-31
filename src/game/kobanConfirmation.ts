// kobanConfirmation.ts -- the game's question before it spends kobans.
import { getHHVars, setHHVars } from "./gameVars";

/** Runs the action without the game asking the player to confirm the kobans. */
export function withoutKobanConfirmation(action: () => void): void {
    const isConfirmed = getHHVars("Hero.infos.hc_confirm");
    setHHVars("Hero.infos.hc_confirm", true);
    action();
    setHHVars("Hero.infos.hc_confirm", isConfirmed);
}
