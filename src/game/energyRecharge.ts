// energyRecharge.ts -- buys energy for kobans through the game's own recharge.
import { getHHVars, setHHVars } from "./gameVars";
import { getHero } from "./HeroHelper";
import type { EnergyName } from "./HeroHelper";

/** Without the game asking the player to confirm the kobans. */
export function rechargeEnergy(energy: EnergyName, amount: number, price: number): void {
    const hero = getHero();
    const isConfirmed = getHHVars("Hero.infos.hc_confirm");
    setHHVars("Hero.infos.hc_confirm", true);
    // The game wants the button that was clicked.
    hero.recharge($("button.orange_text_button.manual-recharge"), energy, amount, price);
    setHHVars("Hero.infos.hc_confirm", isConfirmed);
}
