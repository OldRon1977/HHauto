// Pantheon.ts -- Automates Pantheon fights.
//
// The Pantheon is a ladder of temple fights paid with worship energy. This
// module decides when to fight (threshold, booster, a pantheon daily goal,
// paranoia) and walks to the next temple's fight, with its cooldown timer.
//
// Depends on: Pantheon.pure.ts (the fight decision), mechanics/paranoiaSpendings.ts, mechanics/equippedBoosters.ts
// Used by: Service/AutoLoop.ts, Service/InfoService.ts, Service/ParanoiaService.ts and others
//
import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getPage } from "../game/PageHelper";
import { getStoredValue, setStoredValue } from "../core/storage/storage";
import { randomInterval } from "../core/random";
import { checkTimer, setTimer } from "../core/timers/timers";
import { getTimeLeft } from "../mechanics/timeLeft";
import { pInfoRow } from "../core/pInfoRow";
import { queryStringGetParam } from "../game/UrlHelper";
import { gotoPage } from "../game/PageNavigationService";
import { isAnyNormalBoosterActive } from "../mechanics/equippedBoosters";
import { readPlannedSpending } from "../mechanics/paranoiaSpendings";
import { logHHAuto } from "../core/log/log";
import { isFeatureUnlocked } from "../mechanics/featureGate";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { incrementPantheonDailyGoal, isPantheonDailyGoal } from '../mechanics/pantheonDailyGoal';
import { decideShouldFight } from './Pantheon.pure';

export class Pantheon {

    static getEnergy() {
        return Number(getHHVars('Hero.energies.worship.amount'));
    }

    static getEnergyMax() {
        return Number(getHHVars('Hero.energies.worship.max_regen_amount'));
    }

    static getPinfo() {
        const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoPantheonThreshold)) || 0;
        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoPantheonRunThreshold)) || 0;

        const boostLimited = getStoredValue(HHStoredVarPrefixKey+SK.autoPantheonBoostedOnly) === "true" && !isAnyNormalBoosterActive();
        let label = getTextForUI("autoPantheonTitle","elementText")+' '+Pantheon.getEnergy()+'/'+Pantheon.getEnergyMax();
        if (runThreshold > 0) {
            label += ' ('+threshold+'<'+Pantheon.getEnergy()+'<='+runThreshold+')';
        }
        if (boostLimited) {
            label += ' ' + getTextForUI("boostMissing","elementText");
        }
        const waiting = runThreshold > 0 && Pantheon.getEnergy() < runThreshold;
        const value = waiting ? getTextForUI("waitRunThreshold","elementText") : getTimeLeft('nextPantheonTime');
        return pInfoRow(label, value, boostLimited
            ? { style: 'color:red!important;', title: getTextForUI("boostMissing","elementText") }
            : {});
    }

    static isEnabled(){
        return isFeatureUnlocked('pantheon');
    }

    static isTimeToFight(){
        const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoPantheonThreshold)) || 0;
        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoPantheonRunThreshold)) || 0;
        const humanLikeRun = getStoredValue(HHStoredVarPrefixKey+TK.PantheonHumanLikeRun) === "true";

        const energy = Pantheon.getEnergy();
        const needBoosterToFight = getStoredValue(HHStoredVarPrefixKey+SK.autoPantheonBoostedOnly) === "true";
        const haveBoosterEquipped = isAnyNormalBoosterActive();
        const timerExpired = checkTimer('nextPantheonTime');

        // Energy gate (mirrors the pure function) -- pre-computed only
        // for the diagnostic log line below.
        const energyAboveThreshold =
            (humanLikeRun && energy > threshold)
            || energy > Math.max(threshold, runThreshold - 1);

        if (timerExpired && energyAboveThreshold && needBoosterToFight && !haveBoosterEquipped) {
            logHHAuto('Time for pantheon but no booster equipped');
        }

        return decideShouldFight({
            energy,
            threshold,
            runThreshold,
            humanLikeRun,
            timerExpired,
            paranoiaSpending: readPlannedSpending('worship'),
            needBoosterToFight,
            haveBoosterEquipped,
            isDailyGoal: isPantheonDailyGoal(),
        });
    }

    static run()
    {
        logHHAuto("Performing auto Pantheon.");
        // Confirm if on correct screen.
        var page = getPage();
        var current_worship = Pantheon.getEnergy();
        if(page === ConfigHelper.getHHScriptVars("pagesIDPantheon"))
        {
            logHHAuto("On pantheon page.");
            logHHAuto("Remaining worship : "+ current_worship);
            if ( current_worship > 0 )
            {
                const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoPantheonRunThreshold)) || 0;
                if (runThreshold > 0) {
                    setStoredValue(HHStoredVarPrefixKey+TK.PantheonHumanLikeRun, "true");
                }
                const pantheonButton = $("#pantheon_tab_container .bottom-container .blue_button_L.pantheon-pre-battle-btn");
                const templeID = queryStringGetParam(new URL(pantheonButton[0].getAttribute("href")||'',window.location.origin).search, 'id_opponent');
                if (pantheonButton.length > 0 && templeID !== null )
                {
                    logHHAuto("Going to fight Temple : " + templeID);
                    if (incrementPantheonDailyGoal()) logHHAuto('Increment pantheon daily goals');
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDPantheonPreBattle"),{id_opponent:templeID});
                }
                else
                {
                    logHHAuto("Issue to find templeID retry in 60secs.");
                    setTimer('nextPantheonTime', randomInterval(60, 70));
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                }
            }
            else
            {
                if (getHHVars('Hero.energies.worship.next_refresh_ts') === 0)
                {
                    setTimer('nextPantheonTime', randomInterval(15*60, 17*60));
                }
                else
                {
                    const next_refresh = getHHVars('Hero.energies.worship.next_refresh_ts')
                    setTimer('nextPantheonTime', randomInterval(next_refresh+10, next_refresh + 180));
                }
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            }
            return;
        }
        else if (page === ConfigHelper.getHHScriptVars("pagesIDPantheonPreBattle"))
        {
            logHHAuto("On pantheon-pre-battle page.");
            const templeID = queryStringGetParam(window.location.search,'id_opponent');
            logHHAuto("Go and fight temple :"+templeID);
            const pantheonTempleBattleButton =$("#pre-battle .battle-buttons .green_button_L.battle-action-button.pantheon-single-battle-button[data-pantheon-id='"+templeID+"']");
            if (pantheonTempleBattleButton.length >0)
            {
                setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
                logHHAuto("setting autoloop to false");
                pantheonTempleBattleButton[0].click();
            }
            else
            {
                logHHAuto("Issue to find temple battle button retry in 60secs. Disabling pantheon battle.");
                setStoredValue(HHStoredVarPrefixKey + SK.autoPantheon, "false");
                setTimer('nextPantheonTime', randomInterval(60, 70));
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            }
        }
        else
        {
            // Switch to the correct screen
            logHHAuto("Remaining worship : "+ current_worship);
            if ( current_worship > 0 )
            {
                logHHAuto("Switching to pantheon screen.");
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDPantheon"));

                return;
            }
            else
            {
                if (getHHVars('Hero.energies.worship.next_refresh_ts') === 0)
                {
                    setTimer('nextPantheonTime', randomInterval(15*60, 17*60));
                }
                else
                {
                    const next_refresh = getHHVars('Hero.energies.worship.next_refresh_ts')
                    setTimer('nextPantheonTime', randomInterval(next_refresh+10, next_refresh + 180));
                }
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            }
            return;
        }
    }
}