// HeroHelper.ts
//
// Provides read access to the player's hero data (class, level, money,
// kobans) and actions that modify the hero: stat upgrades and booster
// equipping. Hero data lives on the game's global `window.shared.Hero`,
// accessed via unsafeWindow.
//
// Why stat upgrade logic lives here: Upgrading stats is a sequential,
// recursive process (buy one increment, wait, repeat) that only touches
// hero data. Keeping it next to the accessors avoids circular deps
// with the Module layer.
//
// Used by: index and StartService (boot), the fight and shop modules
//          (hero stats, class, level), TeamModule, ParanoiaService.
import { addNutakuSession } from "../Service/PageNavigationService";
import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "../game/ajax";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { KKHero } from "../game/types/KKHero";
import { ConfigHelper } from '../game/ConfigHelper';
import { getHHVars } from "./HHHelper";
import { deleteStoredValue, getStoredJSON, getStoredValue, setStoredValue } from "../core/storage/storage";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";

// AutoLoop retry kick, injected from the boot path (src/index.ts) instead of
// a static Helper -> Service/AutoLoop import: that edge routed HeroHelper
// through 154 of the baseline import cycles (ARCH-001; same pattern as
// setPachinkoAutoLoopKick).
let autoLoopKick: () => void = () => {};
export function setHeroAutoLoopKick(kick: () => void) {
    autoLoopKick = kick;
}

export function getHero():KKHero
{
    if(unsafeWindow.shared?.Hero === undefined)
    {
        setTimeout(autoLoopKick, Number(getStoredValue(HHStoredVarPrefixKey+TK.autoLoopTimeMili)) || 1000);
    }
    // Historic contract: callers treat a missing Hero as "page not ready"
    // and bail out via the autoLoop retry above, so the declared return
    // type stays non-optional (WART-001).
    return unsafeWindow.shared?.Hero as KKHero;
}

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

export class HeroHelper {

    static getPlayerId():number {
        return getHHVars('Hero.infos.id');
    }

    static getClass():number {
        return getHHVars('Hero.infos.class');
    }

    /**
     * The hero's level, never below the highest one this browser has seen.
     *
     * The game does not serve a consistent snapshot: measured 2026-09-09,
     * two page loads six seconds apart carried `Hero.infos.level` 36 and 17,
     * with `Xp` and `caracs` differing to match while `questing` was current
     * on both. A page that loads the low value keeps it for its whole
     * lifetime, and every `getLevel() >= LEVEL_MIN_*` gate reads it: at a
     * true level of 36 a stale 17 silently switches off Path of Valor, Path
     * of Glory and League -- no error, no log, just three modules that do
     * nothing.
     *
     * A level never decreases, so remembering the maximum is safe. The raw
     * global stays available for callers that want exactly what this page
     * was served -- `Pipeline.config` reads it directly for its shop-refresh
     * comparison, where a stale-low value only delays a check.
     *
     * The maximum is stored as `<hero id>:<level>` and only counts for that
     * hero. The key lives in localStorage, one per browser and game site,
     * and a second account in the same browser otherwise inherits the first
     * one's level: stat buying then aims at the other account's cap and the
     * game answers "over your maximum" on every page load. A value without
     * a matching id -- another account, or a page without hero data -- is
     * not used.
     */
    static getLevel():number {
        const live = Number(getHHVars('Hero.infos.level'));
        const id = String(getHHVars('Hero.infos.id', false) ?? '');
        if (id === '' || id === 'undefined' || id === 'null') return live;

        const [seenId, seenLevel] = String(getStoredValue(HHStoredVarPrefixKey + TK.heroMaxLevel) ?? '').split(':');
        const seen = seenId === id ? Number(seenLevel) || 0 : 0;
        if (Number.isFinite(live) && live > seen) {
            setStoredValue(HHStoredVarPrefixKey + TK.heroMaxLevel, id + ':' + live);
            return live;
        }
        return seen > 0 ? seen : live;
    }

    static getMoney():number {
        return getHHVars('Hero.currencies.soft_currency');
    }

    static getKoban():number {
        return getHHVars('Hero.currencies.hard_currency');
    }

    static haveBoosterInInventory(idBooster:string) {
        const HaveBooster=getStoredJSON<Record<string, any>>(HHStoredVarPrefixKey+TK.haveBooster, {});
        const boosterOwned = HaveBooster.hasOwnProperty(idBooster) ? Number(HaveBooster[idBooster]) : 0;
        return boosterOwned > 0
    }

    static async equipBooster(booster:any):Promise<boolean> {
        if(!booster) return Promise.resolve(false);
        if(!HeroHelper.haveBoosterInInventory(booster.identifier)) {
            logHHAuto("Booster " + booster + " not in inventory");
            return Promise.resolve(false);
        }
        let itemId = ConfigHelper.getHHScriptVars("boosterId_" + booster.identifier, false);
        if (!itemId) {
            itemId = booster.id_item;
        }
        //action=market_equip_booster&id_item=316&type=booster
        setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
        logHHAuto("equipBooster: Equip "+booster.name+" (id_item="+itemId+"), setting autoloop to false");
        const params = {
            action: "market_equip_booster",
            id_item: itemId,
            type: "booster"
        };

        // sandalwoodFailure counts refused Sandalwood equips, and three of them
        // switch the user's +Event/+Mythic/+Raid Sandalwood setting off. Every
        // booster used to count into it, so a mythic-list entry the game
        // refuses as conflicting could turn off an unrelated setting
        // (issue #1874).
        const countsAsSandalwoodFailure = booster.identifier === 'MB1';

        return new Promise((resolve) => {
            // change referer
            const currentPath = window.location.href.replace('http://', '').replace('https://', '').replace(window.location.hostname, '');
            window.history.replaceState(null, '', addNutakuSession('/shop.html') as string);

            // Guard: ensure we resolve exactly once, even if both AJAX callback and timeout fire.
            let settled = false;
            let timeoutId: ReturnType<typeof setTimeout> | null = null;
            const settle = (value: boolean) => {
                if (settled) return;
                settled = true;
                if (timeoutId !== null) clearTimeout(timeoutId);
                setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "true");
                setTimeout(autoLoopKick,randomInterval(500,800));
                resolve(value);
            };

            // Safety timeout in case the AJAX call never invokes either callback
            // (seen in the wild when the referer swap collides with navigation). Without
            // this, the promise would hang forever and the autoLoop stays paused.
            timeoutId = setTimeout(() => {
                if (settled) return;
                logHHAuto('equipBooster: AJAX timeout after 15s — resolving with false and invalidating boosterStatus');
                // Treat a hang as "state unknown": drop the freshness stamp so the next
                // auto-equip cycle re-reads boosterStatus from the market.
                deleteStoredValue(HHStoredVarPrefixKey + TK.boosterStatusLastUpdate);
                if (countsAsSandalwoodFailure) HeroHelper.getSandalWoodEquipFailure(true);
                settle(false);
            }, 15000);

            // A refused equip never reaches the callbacks below: the game's
            // hh_ajax hands success:false to its own error handler, which only
            // shows #simple_text_popup (measured, and read in the game's
            // shared.js). Waiting for the callback meant waiting out the 15 s
            // timeout with the refusal already on screen. A new error popup is
            // the refusal, so it settles the equip at once.
            const errorPopupsBefore = document.querySelectorAll('#simple_text_popup').length;
            const watchRefusal = () => {
                if (settled) return;
                if (document.querySelectorAll('#simple_text_popup').length > errorPopupsBefore) {
                    logHHAuto('equipBooster: the game refused the equip (error popup), resolving with false');
                    deleteStoredValue(HHStoredVarPrefixKey + TK.boosterStatusLastUpdate);
                    if (countsAsSandalwoodFailure) HeroHelper.getSandalWoodEquipFailure(true);
                    settle(false);
                    return;
                }
                setTimeout(watchRefusal, 200);
            };
            setTimeout(watchRefusal, 200);

            getHHAjax()!(params, function(data: any) {
                logHHAuto(`equipBooster: AJAX success callback, data.success=${data.success}, full response=${JSON.stringify(data)}`);
                if (data.success) {
                    logHHAuto('equipBooster: Booster equipped successfully');
                } else {
                    logHHAuto('equipBooster: Server returned success:false (may already be equipped)');
                    // A success:false response means our local boosterStatus is
                    // out of sync with the server (another browser/tab probably equipped
                    // boosters while we were paused). Invalidate the freshness timestamp
                    // so autoEquipBoosters refreshes from the market before retrying.
                    deleteStoredValue(HHStoredVarPrefixKey + TK.boosterStatusLastUpdate);
                    if (countsAsSandalwoodFailure) HeroHelper.getSandalWoodEquipFailure(true); // Increase failure
                }
                logHHAuto(`equipBooster: resolving with ${data.success}`);
                settle(!!data.success);
            }, function (err: any){
                logHHAuto('equipBooster: AJAX error callback - ' + err);
                // Network/server error also implies our cached state may be wrong — invalidate.
                deleteStoredValue(HHStoredVarPrefixKey + TK.boosterStatusLastUpdate);
                if (countsAsSandalwoodFailure) HeroHelper.getSandalWoodEquipFailure(true); // Increase failure
                logHHAuto('equipBooster: resolving with false');
                settle(false);
            });
            // change referer
            window.history.replaceState(null, '', addNutakuSession(currentPath) as string);
        });

    }

    static getSandalWoodEquipFailure(increase:boolean=false){
        const numberFailureStr:string = getStoredValue(HHStoredVarPrefixKey+TK.sandalwoodFailure) ?? '0';
        let numberFailure = numberFailureStr ? Number(numberFailureStr): 0;
        if(isNaN(numberFailure)) numberFailure = 0;
        if(increase) numberFailure = numberFailure + 1;
        setStoredValue(HHStoredVarPrefixKey+TK.sandalwoodFailure, numberFailure);
        return numberFailure;
    }
}