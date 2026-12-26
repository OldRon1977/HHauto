// Troll.ts -- the troll fight: the way to the troll, single, x10 and x50 fights.
//
// Which troll is fought is decided in features/troll/target.ts, whether fights
// are bought in mechanics/fightPurchase.ts.
//
// Depends on: mechanics/eventVisit.ts (event routing), Booster
// Used by: Service/Pipeline.config.ts
//
import { ConfigHelper } from "../game/ConfigHelper";
import { HeroHelper, readEnergy } from "../game/HeroHelper";
import { getHHVars, setHHVars } from "../game/gameVars";
import { getPage } from "../game/PageHelper";
import { getStoredValue, setStoredValue } from "../core/storage/storage";
import { clearTimer } from "../core/timers/timers";
import { nowMs } from "../core/clock";
import { queryStringGetParam } from "../game/UrlHelper";
import { gotoPage } from "../game/PageNavigationService";
import {
    waitForAjaxIdle,
    acquirePostMutex,
    releasePostMutex,
    awaitServerSettleAfterPost,
    AJAX_IDLE_TIMEOUT_MS,
    AJAX_IDLE_SETTLE_MS,
} from "../game/ajaxTracker";
import { logHHAuto } from "../core/log/log";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import type { StoredEventGirl } from '../game/EventGirl';
import { readEventGirl, readMythicEventGirl } from "../mechanics/eventGirls";
import { buyFights, chooseEventFightPurchase, chooseRaidFightPurchase } from "../mechanics/fightPurchase";
import type { LoveRaid } from '../game/LoveRaid';
import { chooseRaid, chooseStarRaid, isAnyLoveRaidEnabled, isLoveRaidEnabled, readTrollRaids } from "../mechanics/loveRaids";
import { expectBattleAnswer } from "../mechanics/battleAnswer";
import { takeTrollRewards } from "../mechanics/trollRewards";
import { findLastTroll, getTrollName } from "../mechanics/trolls";
import { girlsLeftByTroll } from "../features/troll/state";
import { chooseTroll, isTrollWithGirlsWanted, UNDECIDED } from "../features/troll/target";
import { Booster } from './Booster';
import { visitEvent } from "../mechanics/eventVisit";

export class Troll {
    static isEnabled(){
        return ConfigHelper.getHHScriptVars("isEnabledTrollBattle", false) && getHHVars('Hero.infos.questing.id_world') > 0
    }

    static isTrollFightActivated(){
        return Troll.isEnabled() &&
        (
            getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true"
            || getStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest) === "true"
            || getStoredValue(HHStoredVarPrefixKey + SK.plusEventMythic) === "true"
            || getStoredValue(HHStoredVarPrefixKey + SK.plusEvent) === "true"
            || isAnyLoveRaidEnabled()
        )
    }

    static async doBossBattle()
    {
        var currentPower = readEnergy("fight");
        if(currentPower < 1)
        {
            const eventGirl = readEventGirl();
            const eventMythicGirl = readMythicEventGirl();
            const raidStarsRaid = chooseStarRaid();
            const loveRaid = isLoveRaidEnabled() ? chooseRaid() : undefined;
            if (
                !chooseEventFightPurchase(eventGirl, false) && !chooseEventFightPurchase(eventMythicGirl, false) &&
                !chooseRaidFightPurchase(loveRaid, false) && !chooseRaidFightPurchase(raidStarsRaid, false))
            {
                return false;
            }
        }

        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoTrollRunThreshold)) || 0;
        if (runThreshold > 0 && currentPower === runThreshold) {
            setStoredValue(HHStoredVarPrefixKey+TK.TrollHumanLikeRun, "true");
        }

        let TTF = chooseTroll();
        const currentPage = getPage();

        // Not "no target": saying so in the log read like a decision right
        // after the navigation line.
        if (TTF === UNDECIDED) return false;

        if (!TTF || TTF <= 0) {
            // The retry-then-troll-1 path below assumes some troll is unlocked.
            // On a world-1 account none is, and troll 1 is the dead page
            // described in chooseTroll. Leave before the retry: it would
            // only delay the same navigation by one run.
            if (findLastTroll() <= 0) {
                logHHAuto('No troll unlocked in this world yet, skipping fight.');
                return false;
            }
            if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true" && !isTrollWithGirlsWanted()) {
                // Fixed troll or "last troll" mode: retry once, then fallback to troll 1
                if (getStoredValue(HHStoredVarPrefixKey + TK.TrollInvalid) === "true") {
                    logHHAuto(`ERROR: Invalid troll N°${TTF}, again, going to first troll`);
                    TTF = 1;
                } else {
                    logHHAuto(`ERROR: Invalid troll N°${TTF}, do not fight, retry...`);
                    setStoredValue(HHStoredVarPrefixKey + TK.TrollInvalid, "true");
                    return true;
                }
            } else {
                // First/last troll with girls found no valid target, or events/raids only mode
                logHHAuto("No troll target found, skipping fight.");
                return false;
            }
        }

        // Valid troll resolved: clear the one-shot invalid-retry guard so a future
        // invalid target can retry once again.
        if (getStoredValue(HHStoredVarPrefixKey + TK.TrollInvalid) === "true") {
            setStoredValue(HHStoredVarPrefixKey + TK.TrollInvalid, "false");
        }

        const needSW = Booster.needSandalWoodEquipped(TTF);
        if (needSW)
        {
            if (currentPage !== ConfigHelper.getHHScriptVars("pagesIDShop")) {
                logHHAuto('Sandalwood needed: going to Shop page to update booster status');
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
                return true;
            } else {
                Booster.collectBoostersFromMarket();
                const equipped = await Booster.equipeSandalWoodIfNeeded(TTF);
                if(equipped) {
                    Booster.collectBoostersFromMarket();
                }
            }
        }

        logHHAuto(`Fighting troll N°${TTF}, ${getTrollName(TTF)}`);

        // Battles the latest boss.
        // Navigate to latest boss.
        if (currentPage === ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle") && window.location.search.includes("id_opponent=" + TTF))
        {
            // On the battle screen.
            await Troll.CrushThemFights();
            return true;
        }
        else
        {
            logHHAuto("Navigating to chosen Troll.");
            setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
            logHHAuto("setting autoloop to false");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"),{id_opponent:TTF});
            return true;
        }
    }

    static async CrushThemFights()
    {
        if (getPage() === ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle")) {
            logHHAuto("On Pre battle page.");
            const TTF:number = Number(queryStringGetParam(window.location.search,'id_opponent'));

            const battleButton = $('#pre-battle .battle-buttons .green_button_L.battle-action-button');
            const battleButtonX10 = $('#pre-battle .battle-buttons button.autofight[data-battles="10"]');
            const battleButtonX50 = $('#pre-battle .battle-buttons button.autofight[data-battles="50"]');
            const battleButtonX10Price = Number(battleButtonX10.attr('price'));
            const battleButtonX50Price = Number(battleButtonX50.attr('price'));
            const hcConfirmValue = getHHVars('Hero.infos.hc_confirm');
            const previousPower = Number(getStoredValue(HHStoredVarPrefixKey+TK.trollPoints)) || 0;
            const currentPower = readEnergy("fight");

            var checkPreviousFightDone = function(){
                // The goal of this function is to detect slow server response to avoid loop without fight
                if(previousPower > 0 && previousPower === currentPower) {
                    setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
                    logHHAuto("Server seems slow to reply, setting autoloop to false to wait for troll page to load");
                }
            }

            //check if girl still available at troll in case of event
            if (TTF !== null)
            {
                let eventTrollGirl: StoredEventGirl | undefined;
                const eventGirl = readEventGirl();
                const eventMythicGirl = readMythicEventGirl();
                let loveRaid: LoveRaid | undefined = undefined;
                const rewardGirlz = $("#pre-battle .oponnent-panel .opponent_rewards .rewards_list .slot.girl_ico[data-rewards]");
                const trollGirlRewards = rewardGirlz.attr('data-rewards') || '';
                if (eventMythicGirl.girl_id && TTF === eventMythicGirl.troll_id && eventMythicGirl.is_mythic && getStoredValue(HHStoredVarPrefixKey + SK.plusEventMythic) === "true")
                {
                    eventTrollGirl = eventMythicGirl;
                    if (rewardGirlz.length === 0 || !trollGirlRewards.includes('"id_girl":' + eventMythicGirl.girl_id))
                    {
                        logHHAuto(`Seems ${eventMythicGirl.name} is no more available at troll ${getTrollName(TTF)}. Going to event page.`);
                        visitEvent(eventMythicGirl.event_id);
                        return true;
                    }
                }
                if (eventGirl.girl_id && TTF === eventGirl.troll_id && !eventGirl.is_mythic && getStoredValue(HHStoredVarPrefixKey + SK.plusEvent) === "true")
                {
                    eventTrollGirl = eventGirl;
                    if (rewardGirlz.length === 0 || !trollGirlRewards.includes('"id_girl":' + eventGirl.girl_id)) {
                        logHHAuto(`Seems ${eventGirl.name} is no more available at troll ${getTrollName(TTF)}. Going to event page.`);
                        visitEvent(eventGirl.event_id);
                        return true;
                    }
                }
                if (rewardGirlz.length === 0 && isTrollWithGirlsWanted())
                {
                    logHHAuto(`Seems no more girls available at troll ${getTrollName(TTF)}, looking for next troll.`);
                    const girlsLeft = girlsLeftByTroll.read() ?? [];
                    girlsLeft[TTF - 1] = 0;
                    girlsLeftByTroll.write(girlsLeft);
                    const newTroll = chooseTroll();
                    if (newTroll > 0 && TTF !== newTroll) {
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"), { id_opponent: newTroll });
                        return true;
                    } else {
                        logHHAuto(`Same troll found and no girls available, stopping troll fight.`);
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                        return;
                    }
                }
                const eventPurchase = eventTrollGirl && chooseEventFightPurchase(eventTrollGirl);
                if (eventPurchase)
                {
                    buyFights(eventPurchase);
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"),{id_opponent:TTF});
                    return true;
                }

                if (isAnyLoveRaidEnabled()) {
                    loveRaid = readTrollRaids().find(raid => raid.trollId === TTF);
                    if (loveRaid && (rewardGirlz.length === 0 || !trollGirlRewards.includes('"id_girl":' + loveRaid.id_girl))) {
                        logHHAuto(`Seems girl ${loveRaid.id_girl} is no more available at troll ${getTrollName(TTF)}. Going to love Raid.`);
                        clearTimer('nextLoveRaidTime');
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDLoveRaid"));
                        return true;
                    }
                    const raidPurchase = chooseRaidFightPurchase(loveRaid);
                    if (raidPurchase)
                    {
                        buyFights(raidPurchase);
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"), { id_opponent: TTF });
                        return true;
                    }
                }


                if
                    (
                        (Number.isInteger(eventTrollGirl?.shards) || loveRaid?.girl_to_win)
                        && battleButtonX10.length > 0
                        && battleButtonX50.length > 0
                        && getStoredValue(HHStoredVarPrefixKey+TK.autoTrollBattleSaveQuest) !== "true"
                    )
                {

                    const remainingEventShards: number = eventTrollGirl ? Number(100 - eventTrollGirl?.shards): 0;
                    const remainingLoveRaidShards: number = loveRaid ? Number(100 - loveRaid?.girl_shards) : 0;
                    const remainingShards = remainingEventShards + remainingLoveRaidShards; // If Troll have both
                    const bypassThreshold = (
                        (eventTrollGirl?.is_mythic && getStoredValue(HHStoredVarPrefixKey+SK.plusEventMythic) ==="true"
                        )
                        || (loveRaid?.girl_to_win && getStoredValue(HHStoredVarPrefixKey+SK.autoTrollLoveRaidByPassThreshold) === "true"
                        )
                    );

                    const minShardsx50 = getStoredValue(HHStoredVarPrefixKey + SK.minShardsX50);
                    if (getStoredValue(HHStoredVarPrefixKey+SK.useX50Fights) === "true"
                        && minShardsx50 && Number.isInteger(Number(minShardsx50)) && remainingShards >= Number(minShardsx50)
                        && (battleButtonX50Price === 0 || HeroHelper.getKoban()>=battleButtonX50Price+Number(getStoredValue(HHStoredVarPrefixKey+SK.kobanBank)))
                        && currentPower >= 50
                        && (currentPower >= (Number(getStoredValue(HHStoredVarPrefixKey+SK.autoTrollThreshold)) + 50)
                            || bypassThreshold
                        )
                        && (eventTrollGirl?.is_mythic || getStoredValue(HHStoredVarPrefixKey+SK.useX50FightsAllowNormalEvent) === "true")
                    )
                    {
                        logHHAuto("Going to crush 50 times: "+getTrollName(TTF)+' for '+battleButtonX50Price+' kobans.');

                        if (!acquirePostMutex('troll:battleX50')) {
                            logHHAuto('Troll: another POST in flight, deferring x50 battle');
                            return;
                        }
                        const x50Start = nowMs();
                        setHHVars('Hero.infos.hc_confirm',true);
                        const waitForAnswer = expectBattleAnswer();
                        battleButtonX50[0].click();
                        setHHVars('Hero.infos.hc_confirm',hcConfirmValue);
                        logHHAuto(`Crushed 50 times: ${getTrollName(TTF)} for ${battleButtonX50Price} kobans.`);
                        if (getStoredValue(HHStoredVarPrefixKey+TK.questRequirement) === "battle") {
                            // Battle Done.
                            setStoredValue(HHStoredVarPrefixKey+TK.questRequirement, "none");
                        }
                        takeTrollRewards();
                        await waitForAnswer();
                        const x50Idle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
                        const x50Duration = nowMs() - x50Start;
                        releasePostMutex();
                        if (x50Idle) await awaitServerSettleAfterPost(x50Duration);
                        else logHHAuto('Troll: x50 AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, skipping settle');
                        return;
                    }
                    else
                    {
                        if (getStoredValue(HHStoredVarPrefixKey+SK.useX50Fights) === "true")
                        {
                            logHHAuto(`Unable to use x50 for ${battleButtonX50Price} kobans,fights : ${readEnergy("fight")}/50, remaining shards : ${remainingShards}/${getStoredValue(HHStoredVarPrefixKey + SK.minShardsX50)}, kobans : ${HeroHelper.getKoban()}/${Number(getStoredValue(HHStoredVarPrefixKey + SK.kobanBank))}`);
                        }
                    }

                    const minShardsX10 = getStoredValue(HHStoredVarPrefixKey + SK.minShardsX10);
                    if (getStoredValue(HHStoredVarPrefixKey+SK.useX10Fights) === "true"
                        && minShardsX10 && Number.isInteger(Number(minShardsX10)) && remainingShards >= Number(minShardsX10)
                        && (battleButtonX10Price === 0 || HeroHelper.getKoban()>=battleButtonX10Price+Number(getStoredValue(HHStoredVarPrefixKey+SK.kobanBank)))
                        && currentPower >= 10
                        && (currentPower >= (Number(getStoredValue(HHStoredVarPrefixKey+SK.autoTrollThreshold)) + 10)
                            || bypassThreshold
                        )
                        && (eventTrollGirl?.is_mythic || getStoredValue(HHStoredVarPrefixKey+SK.useX10FightsAllowNormalEvent) === "true")
                    )
                    {
                        logHHAuto(`Going to crush 10 times: ${getTrollName(TTF)} for ${battleButtonX10Price} kobans.`);

                        if (!acquirePostMutex('troll:battleX10')) {
                            logHHAuto('Troll: another POST in flight, deferring x10 battle');
                            return;
                        }
                        const x10Start = nowMs();
                        setHHVars('Hero.infos.hc_confirm',true);
                        const waitForAnswer = expectBattleAnswer();
                        battleButtonX10[0].click();
                        setHHVars('Hero.infos.hc_confirm',hcConfirmValue);
                        logHHAuto(`Crushed 10 times: ${getTrollName(TTF)} for ${battleButtonX10Price} kobans.`);
                        if (getStoredValue(HHStoredVarPrefixKey+TK.questRequirement) === "battle") {
                            // Battle Done.
                            setStoredValue(HHStoredVarPrefixKey+TK.questRequirement, "none");
                        }
                        takeTrollRewards();
                        await waitForAnswer();
                        const x10Idle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
                        const x10Duration = nowMs() - x10Start;
                        releasePostMutex();
                        if (x10Idle) await awaitServerSettleAfterPost(x10Duration);
                        else logHHAuto('Troll: x10 AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, skipping settle');
                        return;
                    }
                    else
                    {
                        if (getStoredValue(HHStoredVarPrefixKey+SK.useX10Fights) === "true")
                        {
                            logHHAuto(`Unable to use x10 for ${battleButtonX10Price} kobans,fights : ${readEnergy("fight")}/10, remaining shards : ${remainingShards}/${getStoredValue(HHStoredVarPrefixKey + SK.minShardsX10)}, kobans : ${HeroHelper.getKoban()}/${Number(getStoredValue(HHStoredVarPrefixKey + SK.kobanBank))}`);
                        }
                    }
                }

                //Crushing one by one


                if (currentPower > 0)
                {
                    if ($('#pre-battle div.battle-buttons a.single-battle-button[disabled]').length>0)
                    {
                        logHHAuto("Battle Button seems disabled, force reload of page.");
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                        return;
                    }
                    if(battleButton === undefined || battleButton.length === 0)
                    {
                        logHHAuto("Battle Button was undefined. Disabling all auto-battle.");
                        (<HTMLInputElement>document.getElementById("autoTrollBattle")).checked = false;
                        setStoredValue(HHStoredVarPrefixKey+SK.autoTrollBattle, "false");

                        if (getStoredValue(HHStoredVarPrefixKey+TK.questRequirement) === "battle")
                        {
                            (<HTMLInputElement>document.getElementById("autoQuest")).checked = false;
                            setStoredValue(HHStoredVarPrefixKey+SK.autoQuest, "false");

                            logHHAuto("Auto-quest disabled since it requires battle and auto-battle has errors.");
                        }
                        return;
                    }
                    logHHAuto("Crushing: "+getTrollName(TTF));
                    checkPreviousFightDone();
                    setStoredValue(HHStoredVarPrefixKey+TK.trollPoints, currentPower);
                    if (!acquirePostMutex('troll:battle')) {
                        logHHAuto('Troll: another POST in flight, deferring single battle');
                        return;
                    }
                    const battleStart = nowMs();
                    battleButton[0].click();
                    const battleIdle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
                    const battleDuration = nowMs() - battleStart;
                    releasePostMutex();
                    if (battleIdle) await awaitServerSettleAfterPost(battleDuration);
                    else logHHAuto('Troll: battle AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, skipping settle');
                }
                else
                {
                    // We need more power.
                    const battle_price = 1; // TODO what is the expected value here ?
                    logHHAuto(`Battle requires ${battle_price} power, having ${currentPower}.`);
                    setStoredValue(HHStoredVarPrefixKey+TK.battlePowerRequired, battle_price);
                    if(getStoredValue(HHStoredVarPrefixKey+TK.questRequirement) === "battle")
                    {
                        setStoredValue(HHStoredVarPrefixKey+TK.questRequirement, "P"+battle_price);
                    }
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                    return;
                }
            }
            else
            {
                checkPreviousFightDone();
                setStoredValue(HHStoredVarPrefixKey+TK.trollPoints, currentPower);
                if (!acquirePostMutex('troll:battleNoEvent')) {
                    logHHAuto('Troll: another POST in flight, deferring single battle (no event)');
                    return;
                }
                const battleNoEventStart = nowMs();
                battleButton[0].click();
                const battleNoEventIdle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
                const battleNoEventDuration = nowMs() - battleNoEventStart;
                releasePostMutex();
                if (battleNoEventIdle) await awaitServerSettleAfterPost(battleNoEventDuration);
                else logHHAuto('Troll: battle (no event) AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, skipping settle');
            }
        }
        else
        {
            logHHAuto('Unable to identify page.');
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            return;
        }
        return;
    }

}
