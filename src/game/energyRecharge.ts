// energyRecharge.ts -- buys energy for kobans through the game's own recharge.
import { getHero } from "./HeroHelper";
import type { EnergyName } from "./HeroHelper";
import { withoutKobanConfirmation } from "./kobanConfirmation";

export function rechargeEnergy(energy: EnergyName, amount: number, price: number): void {
    const hero = getHero();
    withoutKobanConfirmation(() => {
        // The game wants the button that was clicked.
        hero.recharge($("button.orange_text_button.manual-recharge"), energy, amount, price);
    });
}
