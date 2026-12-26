// HeroActions.ts
//
// Buying stat points for the hero: a sequential, recursive process (buy one
// increment, wait for the answer, repeat) that only touches hero data. Reading
// the hero is in game/HeroHelper.ts.
//
// Used by: StartService.ts
import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "../game/ajax";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK } from "../config/StorageKeys";
import { getHHVars } from "../game/gameVars";
import { getHero, HeroHelper } from "../game/HeroHelper";
import { getStoredValue } from "../core/storage/storage";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";

// The game answers hero_update_stats but does not move
// shared.Hero.infos.caracN in the running document -- measured 2026-09-11 on
// /waifu.html: the value changed only after a reload. A confirmed buy
// therefore advances the local value itself, the way the money is already
// deducted locally. A buy that is never confirmed (issue #1735: the level-up
// reward screen) leaves the value where it was, and the next call stops
// instead of repeating forever. Timestamp-gated so a later, unrelated run on
// the same page load is not mistaken for no-progress.
let lastStatAttempt: { carac: number; value: number; ts: number } | null = null;

/**
 * Money for raising a stat from `stat` by `count` points. The game charges
 * each point at the curve value of the level it reaches: measured 2026-09-11,
 * 2541 -> 2542 cost 6,173, the curve value of 2542, and the answer then quoted
 * 6,177 (the value of 2543) for the next point.
 */
export function statBuyPrice(stat: number, count: number): number
{
    let total = 0;
    for (let k = 1; k <= count; k++)
    {
        const s = stat + k;
        total += 5 + s*2 + Math.max(0,s-2000)*2 + Math.max(0,s-4000)*2 + Math.max(0,s-6000)*2 + Math.max(0,s-8000)*2;
    }
    return total;
}

export function doStatUpgrades()
{
    //Stats?
    var Hero=getHero();
    var stats=[getHHVars('Hero.infos.carac1'),getHHVars('Hero.infos.carac2'),getHHVars('Hero.infos.carac3')].map(Number);
    var money = HeroHelper.getMoney();
    var M=Number(getStoredValue(HHStoredVarPrefixKey+SK.autoStats));
    var MainStat = stats[HeroHelper.getClass() -1];
    // The cap is 30 points per level on the stat value (the game's help text;
    // at level 10 the buys to 299 and 300 go through, the next one is refused).
    var Limit = HeroHelper.getLevel() * 30;
    var carac = HeroHelper.getClass();
    var mp=0;
    var mults=[60,30,10,1];
    for (var car=0; car<3; car++)
    {
        var s=stats[carac-1];
        for (var mu=0;mu<mults.length;mu++)
        {
            var mult=mults[mu];
            var price = statBuyPrice(s, mult);
            if (carac == HeroHelper.getClass())
            {
                mp=price;
            }
            if ((stats[carac-1]+mult)<=Limit && (money-price)>M && (carac==HeroHelper.getClass() || price<mp/2 || (MainStat+mult)>Limit))
            {
                const nowTs = nowMs();
                if (lastStatAttempt
                    && (nowTs - lastStatAttempt.ts) < 3000
                    && lastStatAttempt.carac === carac
                    && lastStatAttempt.value === stats[carac-1]) {
                    logHHAuto('doStatUpgrades: the last buy of carac'+carac+' was not confirmed by the game'
                        +' (page='+location.pathname+'); stopping to avoid an infinite loop.');
                    lastStatAttempt = null;
                    return;
                }
                lastStatAttempt = { carac: carac, value: stats[carac-1], ts: nowTs };
                logHHAuto('money: '+money+' stat'+carac+': '+stats[carac-1]+' [+'+mult+'] price: '+price);
                money-=price;
                var params = {
                    carac: "carac" + carac,
                    action: "hero_update_stats",
                    nb: mult
                };
                const bought = carac;
                const boughtBy = mult;
                const cost = price;
                getHHAjax()!(params, function(data: any) {
                    logHHAuto('doStatUpgrades resp: success='+!!(data && data.success)
                        +' page='+location.pathname
                        +' carac'+bought+'='+getHHVars('Hero.infos.carac'+bought)
                        +' money='+HeroHelper.getMoney()
                        +' data='+JSON.stringify(data).slice(0,300));
                    if (!data || !data.success) return;
                    const infos = Hero.infos as unknown as Record<string, number>;
                    infos['carac' + bought] = Number(infos['carac' + bought]) + boughtBy;
                    // The answer carries the new balance. Hero.update(..., true) left
                    // currencies.soft_currency where it was (measured 2026-09-11), so
                    // the next round bought with money that was already spent.
                    const balance = Number(data.currency?.soft_currency);
                    if (Number.isFinite(balance)) {
                        Hero.currencies.soft_currency = balance;
                        Hero.update("soft_currency", balance, false);
                    } else {
                        Hero.currencies.soft_currency = Number(Hero.currencies.soft_currency) - cost;
                    }
                    // The next buy waits for this answer. Measured with the
                    // server answering after 3 s: a fixed 300-500 ms re-run
                    // found the stat unchanged and stopped as "not confirmed"
                    // although the buy went through.
                    setTimeout(doStatUpgrades, randomInterval(300,500));
                });
                return;
            }
        }
        carac=(carac+1)%3+1;
    }
}
