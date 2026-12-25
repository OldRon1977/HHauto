// ParanoiaService.ts
//
// Anti-detection system that alternates between "burst" (active) and
// "rest" (idle) periods to mimic human play patterns. During rest,
// all actions stop and the script sits on the home page.
//
// Before entering rest, optionally spends remaining energy to avoid
// wasting regeneration during downtime. Mythic events can bypass
// paranoia to avoid missing time-limited waves.
//
// Used by: AutoLoop (checked every iteration when paranoia is on)
import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { deleteStoredValue, getStoredValue, setStoredValue } from "../core/storage/storage";
import { clearPlannedSpendings, isSpendingBlocked, planSpendings, readTotalPlannedSpending } from "../mechanics/paranoiaSpendings";
import type { PlannedEnergy } from "../mechanics/paranoiaSpendings";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";
import { getSecondsLeft, getTimer, setTimer } from "../core/timers/timers";
import { EventModule } from "../Module/Events/EventModule";
import { Season } from "../Module/Events/Season";
import { LeagueHelper } from "../Module/League";
import { readEnergy, readEnergyCap } from "../game/HeroHelper";
import { PlaceOfPower } from "../Module/PlaceOfPower";
import { QuestHelper } from "../Module/Quest";
import { Troll } from "../Module/Troll";
import { logHHAuto } from "../core/log/log";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { EventGirl } from "../model/EventGirl";
import { getBurst } from "./AutoLoop";
import { gotoPage } from "../game/PageNavigationService";

export class ParanoiaService {
    static MAX_LOOP = 10;
    static countParanoiaLoop = 0;
        static countParanoiaClear = 0;

    static clearParanoiaSpendings() {
        ParanoiaService.countParanoiaLoop = 0;
        clearPlannedSpendings();
        deleteStoredValue(HHStoredVarPrefixKey + TK.NextSwitch);
    }

    //sets spending to do before paranoia
    static setParanoiaSpendings() {
        var maxPointsDuringParanoia;
        var totalPointsEndParanoia;
        const paranoiaSpendings = new Map<PlannedEnergy, number>();
        var paranoiaSpend;
        var currentEnergy;
        var maxEnergy;
        var toNextSwitch;
        const tempNextSwitch = getStoredValue(HHStoredVarPrefixKey + TK.NextSwitch);
        if (tempNextSwitch !== undefined && getStoredValue(HHStoredVarPrefixKey + SK.paranoiaSpendsBefore) === "true") {
            toNextSwitch = Number((Number(tempNextSwitch) - nowMs()) / 1000);

            if (LeagueHelper.isAutoLeagueActivated()) {
                if (!isSpendingBlocked("challenge")) {
                    maxPointsDuringParanoia = Math.ceil((toNextSwitch - Number(getHHVars('Hero.energies.challenge.next_refresh_ts'))) / Number(getHHVars('Hero.energies.challenge.seconds_per_point')));
                    currentEnergy = LeagueHelper.getEnergy();
                    maxEnergy = LeagueHelper.getEnergyMax();
                    totalPointsEndParanoia = currentEnergy + maxPointsDuringParanoia;
                    //if point refreshed during paranoia would go above max
                    if (totalPointsEndParanoia >= maxEnergy) {
                        paranoiaSpend = totalPointsEndParanoia - maxEnergy + 1;
                        paranoiaSpendings.set("challenge", paranoiaSpend);
                        logHHAuto("Setting Paranoia spendings for league : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") spending " + paranoiaSpend);
                    }
                    else {
                        logHHAuto("Setting Paranoia spendings for league : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") No spending ");
                    }
                }
            }
            if (ConfigHelper.getHHScriptVars('isEnabledQuest', false) && (getStoredValue(HHStoredVarPrefixKey + SK.autoQuest) === "true" || (ConfigHelper.getHHScriptVars("isEnabledSideQuest", false) && getStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest) === "true"))) {
                if (!isSpendingBlocked("quest")) {
                    maxPointsDuringParanoia = Math.ceil((toNextSwitch - Number(getHHVars('Hero.energies.quest.next_refresh_ts'))) / Number(getHHVars('Hero.energies.quest.seconds_per_point')));
                    currentEnergy = QuestHelper.getEnergy();
                    maxEnergy = QuestHelper.getEnergyMax();
                    totalPointsEndParanoia = currentEnergy + maxPointsDuringParanoia;
                    //if point refreshed during paranoia would go above max
                    if (totalPointsEndParanoia >= maxEnergy) {
                        paranoiaSpend = totalPointsEndParanoia - maxEnergy + 1;
                        paranoiaSpendings.set("quest", paranoiaSpend);
                        logHHAuto("Setting Paranoia spendings for quest : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") spending " + paranoiaSpend);
                    }
                    else {
                        logHHAuto("Setting Paranoia spendings for quest : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") No spending ");
                    }
                }
            }
            if (ConfigHelper.getHHScriptVars('isEnabledTrollBattle', false) && getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true" && getHHVars('Hero.infos.questing.id_world') > 0) {
                maxPointsDuringParanoia = Math.ceil((toNextSwitch - Number(getHHVars('Hero.energies.fight.next_refresh_ts'))) / Number(getHHVars('Hero.energies.fight.seconds_per_point')));
                currentEnergy = Troll.getEnergy();
                maxEnergy = Troll.getEnergyMax();
                totalPointsEndParanoia = currentEnergy + maxPointsDuringParanoia;
                //if point refreshed during paranoia would go above max
                if (totalPointsEndParanoia >= maxEnergy) {
                    paranoiaSpend = totalPointsEndParanoia - maxEnergy + 1;
                    paranoiaSpendings.set("fight", paranoiaSpend);
                    logHHAuto("Setting Paranoia spendings for troll : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") spending " + paranoiaSpend);
                }
                else {
                    logHHAuto("Setting Paranoia spendings for troll : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") No spending ");
                }
            }
            if (ConfigHelper.getHHScriptVars('isEnabledSeason', false) && getStoredValue(HHStoredVarPrefixKey + SK.autoSeason) === "true") {
                const seasonFocus = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonFocus);
                if (seasonFocus === "girl" || seasonFocus === "girlAndSkin") {
                    logHHAuto('Season auto is on but Season focus restricts fights, no spending kisses.')
                } else {
                maxPointsDuringParanoia = Math.ceil((toNextSwitch - Number(getHHVars('Hero.energies.kiss.next_refresh_ts'))) / Number(getHHVars('Hero.energies.kiss.seconds_per_point')));
                currentEnergy = Season.getEnergy();
                maxEnergy = Season.getEnergyMax();
                totalPointsEndParanoia = currentEnergy + maxPointsDuringParanoia;
                //if point refreshed during paranoia would go above max
                if (totalPointsEndParanoia >= maxEnergy) {
                    paranoiaSpend = totalPointsEndParanoia - maxEnergy + 1;
                    paranoiaSpendings.set("kiss", paranoiaSpend);
                    logHHAuto("Setting Paranoia spendings for Season : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") spending " + paranoiaSpend);
                }
                else {
                    logHHAuto("Setting Paranoia spendings for Season : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") No spending ");
                }
                }
            }
            if (ConfigHelper.getHHScriptVars('isEnabledPantheon', false) && getStoredValue(HHStoredVarPrefixKey + SK.autoPantheon) === "true") {
                maxPointsDuringParanoia = Math.ceil((toNextSwitch - Number(getHHVars('Hero.energies.worship.next_refresh_ts'))) / Number(getHHVars('Hero.energies.worship.seconds_per_point')));
                currentEnergy = readEnergy('worship');
                maxEnergy = readEnergyCap('worship');
                totalPointsEndParanoia = currentEnergy + maxPointsDuringParanoia;
                //if point refreshed during paranoia would go above max
                if (totalPointsEndParanoia >= maxEnergy) {
                    paranoiaSpend = totalPointsEndParanoia - maxEnergy + 1;
                    paranoiaSpendings.set("worship", paranoiaSpend);
                    logHHAuto("Setting Paranoia spendings for Pantheon : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") spending " + paranoiaSpend);
                }
                else {
                    logHHAuto("Setting Paranoia spendings for Pantheon : " + currentEnergy + "+" + maxPointsDuringParanoia + " max gained in " + toNextSwitch + " secs => (" + totalPointsEndParanoia + "/" + maxEnergy + ") No spending ");
                }
            }

            planSpendings(paranoiaSpendings);
        }
    }

    static flipParanoia() {
        var burst = getBurst();

        var Setting = getStoredValue(HHStoredVarPrefixKey + SK.paranoiaSettings);

        var S1 = Setting.split('/').map((s: string) => s.split('|').map((s: string) => s.split(':')));

        var toNextSwitch;
        var period: any;
        var n = new Date(nowMs()).getHours();
        S1[2].some((x: any) => { if (n < x[0]) { period = x[1]; return true; } return false; });

        if (burst) {
            var periods = Object.assign({}, ...S1[1].map((d: any) => ({ [d[0]]: d[1].split('-') })));

            const nextSwitchVal = getStoredValue(HHStoredVarPrefixKey + TK.NextSwitch);
            toNextSwitch = nextSwitchVal ? Number((Number(nextSwitchVal) - nowMs()) / 1000) : randomInterval(Number(periods[period][0]), Number(periods[period][1]));

            //match mythic new wave with end of sleep
            if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollMythicByPassParanoia) === "true" && getTimer("eventMythicNextWave") !== -1 && toNextSwitch > getSecondsLeft("eventMythicNextWave")) {
                logHHAuto("Forced rest only until next mythic wave.");
                toNextSwitch = getSecondsLeft("eventMythicNextWave");
            }

            //bypass Paranoia if ongoing mythic
            if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollMythicByPassParanoia) === "true") {
                const eventMythicGirl: EventGirl = EventModule.getEventMythicGirl();
                if (eventMythicGirl.girl_id && eventMythicGirl.is_mythic) {
                    //mythic onGoing and still have some fight above threshold
                    if (Troll.getEnergy() > 0)
                    {
                        logHHAuto("Forced bypass Paranoia for mythic (can fight).");
                        setTimer('paranoiaSwitch', 60);
                        return;
                    }

                    //mythic ongoing and can buyCombat
                    if (Troll.canBuyFight(eventMythicGirl).canBuy && Troll.getEnergy() == 0) {

                        logHHAuto("Forced bypass Paranoia for mythic (can buy).");
                        setTimer('paranoiaSwitch', 60);
                        return;
                    }
                }
            }

            const remainingSpending = readTotalPlannedSpending();
            if (remainingSpending === undefined && getStoredValue(HHStoredVarPrefixKey + SK.paranoiaSpendsBefore) === "true") {
                setStoredValue(HHStoredVarPrefixKey + TK.NextSwitch, nowMs() + toNextSwitch * 1000);
                ParanoiaService.setParanoiaSpendings();
                return;
            }

            if (remainingSpending === 0 || getStoredValue(HHStoredVarPrefixKey + SK.paranoiaSpendsBefore) === "false") {
                ParanoiaService.clearParanoiaSpendings();
                PlaceOfPower.cleanTempPopToStart();
                //going into hiding
                setStoredValue(HHStoredVarPrefixKey + TK.burst, "false");
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            }
            else if (remainingSpending !== undefined && remainingSpending > 0 && getStoredValue(HHStoredVarPrefixKey + SK.paranoiaSpendsBefore) === "true") {
                // manage wrong values in storage to avoid infinite loop
                ParanoiaService.countParanoiaLoop++;
                if (ParanoiaService.countParanoiaLoop > ParanoiaService.MAX_LOOP) {
                    logHHAuto(`10 times flip without actions, clearParanoiaSpending and update (count: ${ParanoiaService.countParanoiaClear++}) `);
                    ParanoiaService.clearParanoiaSpendings();
                    ParanoiaService.setParanoiaSpendings();
                }
                if (ParanoiaService.countParanoiaClear < ParanoiaService.MAX_LOOP)
                    return;
                else
                    logHHAuto(`10 times clearParanoiaSpending and update, let flip continue`);
            }
            else {
                //refresh remaining
                //let spending go before going in paranoia
                return;
            }
        }
        else {
            //going to work
            setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
            logHHAuto("setting autoloop to false");
            setStoredValue(HHStoredVarPrefixKey + TK.burst, "true");
            var b = S1[0][0][0].split('-');
            toNextSwitch = randomInterval(Number(b[0]), Number(b[1]));
        }
        var message = period + (burst ? " rest" : " burst");
        logHHAuto("PARANOIA: " + message);
        setStoredValue(HHStoredVarPrefixKey + TK.pinfo, message);

        setTimer('paranoiaSwitch', toNextSwitch);
        //force recheck non completed event after paranoia
        if (getStoredValue(HHStoredVarPrefixKey + TK.burst) == "true") {
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
        }
    }
}