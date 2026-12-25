// PathOfGlory.ts -- Path of Glory (PoG) event: tier collection and reward tracking.
//
// Path of Glory is a tiered event: points the game counts elsewhere unlock
// reward tiers. This module reads the remaining time, collects the claimable
// tiers the collect list allows, and sweeps everything in the final window
// when "Collect all" is on.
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
import { HHStoredVarPrefixKey, pogEndAtSeconds } from "../../config/HHStoredVars";
import { SK, TK } from "../../config/StorageKeys";

export class PathOfGlory {
    static getRemainingTime(){
        const timeToEnd = readTimeToEndText('pog_tab_container');

        if ( timeToEnd !== null && (getSecondsLeft("PoGRemainingTime") === 0 || pogEndAtSeconds.read() === undefined) )
        {
            const poGTimer = Number(convertTimeToInt(timeToEnd));
            setTimer("PoGRemainingTime",poGTimer);
            pogEndAtSeconds.write(Math.ceil(nowMs()/1000)+poGTimer);
        }
    }
    static displayRemainingTime()
    {
        showTimeLeftOnHomeTile({
            tile: "path-of-glory",
            badgeId: "HHAutoPoGTimer",
            otherBadgeId: "scriptPogTime",
            timer: "PoGRemainingTime",
            readEndAtSeconds: pogEndAtSeconds.read,
        });
    }
    static isEnabled(){
        return isFeatureUnlocked('pathOfGlory');
    }
    static getRewardButtonToCollect(): HTMLElement[] {
        const rewardsToCollect = getStoredArray<string>(HHStoredVarPrefixKey + SK.autoPoGCollectablesList);

        const buttonsToCollect: HTMLElement[] = [];
        const isPassOwned = ownsPass(POTIONS_PATH_PASS);
        for (const tier of findTiersToClaim('pog_tab_container')) {
            const button = findTierClaimButton(tier);
            if (pickTier(tier, POTIONS_PATH_HALVES, isPassOwned, rewardsToCollect, false, button.getAttribute("tier"))) {
                buttonsToCollect.push(button);
            }
        }
        return buttonsToCollect;
    }
    static goAndCollect()
    {
        if (getPage() === ConfigHelper.getHHScriptVars("pagesIDPoG"))
        {
            PathOfGlory.getRemainingTime();
            const pogEnd = getSecondsLeft("PoGRemainingTime");
            logHHAuto("PoG end in " + debugDate(pogEnd));

            // `pogEnd > 0` is the guard from #1846: getSecondsLeft returns 0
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
            if (pogEnd > 0 && pogEnd < getLimitTimeBeforeEnd() && getStoredValue(HHStoredVarPrefixKey+SK.autoPoGCollectAll) === "true")
            {
                if ($(ConfigHelper.getHHScriptVars("selectorClaimAllRewards")).length > 0)
                {
                    logHHAuto("Going to collect all POG item at once.");
                    setTimeout(function (){
                        $(ConfigHelper.getHHScriptVars("selectorClaimAllRewards"))[0].click();
                        setTimer('nextPoGCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), pogEnd)); // Add timer to check again later if there is new items to collect
                        setTimeout(function (){gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));},500);
                    },500);
                    return true;
                }
                else
                {
                    setTimer('nextPoGCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), pogEnd));
                }
            }
            // "Collect all" is the final-window sweep above, not a second
            // switch for the routine round -- that is what its tooltip says
            // ("collect all items before end ... configured with Collect all
            // timer") and what PathOfValue and PathOfAttraction do. Path of
            // Glory alone carried `|| autoPoGCollectAll` here, from the commit
            // that first brought both files over, so the same two switches
            // behaved differently on two otherwise identical features.
            if (checkTimer('nextPoGCollectTime') && getStoredValue(HHStoredVarPrefixKey+SK.autoPoGCollect) === "true")
            {
                logHHAuto("Checking Path of Glory for collectable rewards.");
                logHHAuto("setting autoloop to false");
                setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
                const buttonsToCollect: HTMLElement[] = PathOfGlory.getRewardButtonToCollect();

                if (buttonsToCollect.length >0)
                {
                    claimInTurn(buttonsToCollect, () => {
                        logHHAuto("Path of Glory collection finished.");
                        setTimer('nextPoGCollectTime',ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180));
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                    });
                    return true;
                }
                else
                {
                    logHHAuto("No Path of Glory reward to collect.");
                    setTimer('nextPoGCollectTime',ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180));
                    setTimer('nextPoGCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), pogEnd));
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                    return false;
                }
            }
            return false;
        }
        else
        {
            logHHAuto("Switching to Path of Glory screen.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDPoG"));
            return true;
        }
    }
}