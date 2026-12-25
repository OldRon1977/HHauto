// PathOfValue.ts -- Path of Value (PoV) event: tier collection and reward tracking.
//
// Path of Valor is a tiered event like Path of Glory: points the game counts
// elsewhere unlock reward tiers. This module reads the remaining time,
// collects the claimable tiers the collect list allows, and sweeps everything
// in the final window when "Collect all" is on.
//
// Used by: AutoLoopPageHandlers.ts (the event page) and Pipeline.config.ts
//          (the collect block)
//
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { findTierClaimButton, findTiersToClaim, POTIONS_PATH_HALVES, POTIONS_PATH_PASS, readTimeToEndText } from "../../game/potionsPathPage";
import { showTimeLeftOnHomeTile } from "../../mechanics/homeTileTimer";
import { claimInTurn, ownsPass, pickTier } from "../../mechanics/rewardTrack";
import { getStoredValue, getStoredArray, setStoredValue } from "../../core/storage/storage";
import { convertTimeToInt } from "../../game/timerText";
import { getLimitTimeBeforeEnd, collectAllDelay } from "../../mechanics/collectAllWindow";
import { nowMs } from "../../core/clock";
import { randomInterval } from "../../core/random";
import { checkTimer, getSecondsLeft, setTimer } from "../../core/timers/timers";
import { debugDate } from "../../core/timers/duration";
import { gotoPage } from "../../game/PageNavigationService";
import { logHHAuto } from "../../core/log/log";
import { isFeatureUnlocked } from "../../mechanics/featureGate";
import { HHStoredVarPrefixKey, povEndAtSeconds } from "../../config/HHStoredVars";
import { SK, TK } from "../../config/StorageKeys";

export class PathOfValue {
    static getRemainingTime(){
        const timeToEnd = readTimeToEndText('pov_tab_container');

        if ( timeToEnd !== null && (getSecondsLeft("PoVRemainingTime") === 0 || povEndAtSeconds.read() === undefined) )
        {
            const poVTimer = Number(convertTimeToInt(timeToEnd));
            setTimer("PoVRemainingTime",poVTimer);
            povEndAtSeconds.write(Math.ceil(nowMs()/1000)+poVTimer);
        }
    }
    static displayRemainingTime()
    {
        showTimeLeftOnHomeTile({
            tile: "path-of-valor",
            badgeId: "HHAutoPoVTimer",
            otherBadgeId: "scriptPovTime",
            timer: "PoVRemainingTime",
            readEndAtSeconds: povEndAtSeconds.read,
        });
    }
    static isEnabled(){
        return isFeatureUnlocked('pathOfValor');
    }
    static getRewardButtonToCollect(): HTMLElement[] {
        const rewardsToCollect = getStoredArray<string>(HHStoredVarPrefixKey + SK.autoPoVCollectablesList);

        const buttonsToCollect: HTMLElement[] = [];
        const isPassOwned = ownsPass(POTIONS_PATH_PASS);
        for (const tier of findTiersToClaim('pov_tab_container')) {
            const button = findTierClaimButton(tier);
            if (pickTier(tier, POTIONS_PATH_HALVES, isPassOwned, rewardsToCollect, false, button.getAttribute("tier"))) {
                buttonsToCollect.push(button);
            }
        }
        return buttonsToCollect;
    }
    static goAndCollect()
    {
        if (getPage() === ConfigHelper.getHHScriptVars("pagesIDPoV"))
        {
            PathOfValue.getRemainingTime();
            const povEnd = getSecondsLeft("PoVRemainingTime");
            logHHAuto("PoV end in " + debugDate(povEnd));

            // `povEnd > 0` is the guard from #1846: getSecondsLeft returns 0
            // both for "no such timer" and for "already expired", so without
            // it an unknown remaining time opened the collect-all gate at any
            // distance from the event end -- and collect-all bypasses the
            // player's own tier filter.
            //
            // No check of the collect-all timer here: that timer only
            // schedules the script's own visit. Once on the page inside the
            // final window, the sweep runs whatever brought the script here
            // -- the collect round used to arrive seconds before that timer
            // ran out and push it back 6 h.
            if (povEnd > 0 && povEnd < getLimitTimeBeforeEnd() && getStoredValue(HHStoredVarPrefixKey+SK.autoPoVCollectAll) === "true")
            {
                if ($(ConfigHelper.getHHScriptVars("selectorClaimAllRewards")).length > 0)
                {
                    logHHAuto("Going to collect all POV item at once.");
                    setTimeout(function (){
                        $(ConfigHelper.getHHScriptVars("selectorClaimAllRewards"))[0].click();
                        setTimer('nextPoVCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), povEnd)); // Add timer to check again later if there is new items to collect
                        setTimeout(function (){gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));},500);
                    },500);
                    return true;
                }
                else
                {
                    setTimer('nextPoVCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), povEnd));
                }
            }
            if (checkTimer('nextPoVCollectTime') && getStoredValue(HHStoredVarPrefixKey+SK.autoPoVCollect) === "true")
            {
                logHHAuto("Checking Path of Valor for collectable rewards.");
                logHHAuto("setting autoloop to false");
                setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
                const buttonsToCollect:HTMLElement[] = PathOfValue.getRewardButtonToCollect();

                if (buttonsToCollect.length >0)
                {
                    claimInTurn(buttonsToCollect, () => {
                        logHHAuto("Path of Valor collection finished.");
                        setTimer('nextPoVCollectTime',ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180));
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                    });
                    return true;
                }
                else
                {
                    logHHAuto("No Path of Valor reward to collect.");
                    setTimer('nextPoVCollectTime',ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180));
                    setTimer('nextPoVCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), povEnd));
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                    return false;
                }
            }
            return false;
        }
        else
        {
            logHHAuto("Switching to Path of Valor screen.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDPoV"));
            return true;
        }
    }
}