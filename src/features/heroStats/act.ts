// act.ts -- buying stat points one purchase after the other: buy, wait for the
// answer, choose again.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { getHero, HeroHelper } from "../../game/HeroHelper";
import { applyStatPurchase, readHeroStat, readPagePath, sendStatPurchase } from "../../game/heroStats";
import { chooseStatPurchase, statLimit } from "./decide";
import { statMoneyReserve } from "./state";

// A buy that is never confirmed (issue #1735: the level-up reward screen)
// leaves the value where it was, and the next call stops instead of repeating
// forever. Timestamp-gated so a later, unrelated run on the same page load is
// not mistaken for no-progress.
let lastStatAttempt: { stat: number; value: number; ts: number } | null = null;

export function buyStats(): void
{
    const hero = getHero();
    const stats = [1, 2, 3].map(readHeroStat);
    const money = HeroHelper.getMoney();
    const purchase = chooseStatPurchase({
        heroClass: Number(HeroHelper.getClass()),
        stats,
        limit: statLimit(HeroHelper.getLevel()),
        money,
        reserve: statMoneyReserve.read(),
    });
    if (!purchase) return;

    const { stat, points, price } = purchase;
    const value = stats[stat - 1];
    const ts = nowMs();
    if (lastStatAttempt
        && (ts - lastStatAttempt.ts) < 3000
        && lastStatAttempt.stat === stat
        && lastStatAttempt.value === value)
    {
        logHHAuto('buyStats: the last buy of carac'+stat+' was not confirmed by the game'
            +' (page='+readPagePath()+'); stopping to avoid an infinite loop.');
        lastStatAttempt = null;
        return;
    }
    lastStatAttempt = { stat, value, ts };
    logHHAuto('money: '+money+' stat'+stat+': '+value+' [+'+points+'] price: '+price);
    sendStatPurchase(stat, points, (answer) => {
        logHHAuto('buyStats resp: success='+!!(answer && answer.success)
            +' page='+readPagePath()
            +' carac'+stat+'='+readHeroStat(stat)
            +' money='+HeroHelper.getMoney()
            +' data='+JSON.stringify(answer).slice(0,300));
        if (!answer || !answer.success) return;
        applyStatPurchase(hero, stat, points, price, answer);
        // The next buy waits for this answer. Measured with the server
        // answering after 3 s: a fixed 300-500 ms re-run found the stat
        // unchanged and stopped as "not confirmed" although the buy went
        // through.
        setTimeout(buyStats, randomInterval(300,500));
    });
}
