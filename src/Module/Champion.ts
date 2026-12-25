// Champion.ts -- Automates the Champions game mode.
//
// Handles map navigation, ticket-based fights, and cooldown timers between
// rounds. The team for a fight is built in mechanics/championTeam.ts.
//
// Used by: Service/AutoLoopPageHandlers.ts, Service/Pipeline.config.ts
//
import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getPage } from "../game/PageHelper";
import { getStoredValue } from "../core/storage/storage";
import { convertTimeToInt } from "../game/timerText";
import { randomInterval } from "../core/random";
import { getSecondsLeft, setTimer } from "../core/timers/timers";
import { gotoPage } from "../game/PageNavigationService";
import { acquirePostMutex } from "../game/ajaxTracker";
import { logHHAuto } from "../core/log/log";
import { safeJsonParse } from "../core/json";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { buildTeamBeforeFight } from "../mechanics/championTeam";
import { readEventChampionGirls } from "../mechanics/eventGirls";
import { clickAndSettle } from "../mechanics/settledClick";
import { ChampionModel } from "../model/Champion";
import { decideNextChampionTime, isEventGirlAvailableOnLockedStage } from './Champion.pure';
import { visitEvent } from "../mechanics/eventVisit";
import { QuestHelper } from "./Quest";

export class Champion {

    static getChampionListFromMap(): ChampionModel[] {
        const Filter = (getStoredValue(HHStoredVarPrefixKey+SK.autoChampsFilter)||'').split(';').map((s: string)=>Number(s));
        const championMap: ChampionModel[] = [];
        const autoChampsForceStartEventGirl = getStoredValue(HHStoredVarPrefixKey + SK.autoChampsForceStartEventGirl) === "true";
        const autoChampsEventGirls = readEventChampionGirls();
        const championWithEventGirl = autoChampsEventGirls.map(a => Number(a.champ_id));
        $('span.stage-bar-tier').each(function(i, tier){
            const champion = new ChampionModel(i, (tier.getAttribute("hh_title")||'').split('/')[0].replace(/[^0-9]/gi, ''), Filter.includes(i+1));

            const timerElm = $($('a.champion-lair div.champion-lair-name')[i+1]).find('span[rel=expires]').text();
            if (timerElm !== undefined && timerElm !== null && timerElm.length > 0) {
                champion.timer = Number(convertTimeToInt(timerElm));
            }
            champion.hasEventGirls = championWithEventGirl.includes(i + 1);
            if (autoChampsForceStartEventGirl && championWithEventGirl.includes(i+1) && champion.timer < 0) {
                // Only treat the champion as "ready now" (timer 0) when the
                // event girl is actually still on the first locked stage.
                // Otherwise the timer scan flags a phantom-ready champion that
                // doChampionStuff refuses to fight, re-arming nextChampionTime
                // every tick (issue #1771 loop). Mirrors the autoChampGirlOnChamp
                // check in doChampionStuff.
                const targetGirlIds = autoChampsEventGirls
                    .filter(a => Number(a.champ_id) === i + 1)
                    .map(a => Number(a.girl_id));
                const lockedStage = $('a.champion-lair[href*=' + Number(i + 1) + '] .stage-icon.locked');
                const parsedLockedStage = lockedStage.length > 0
                    ? safeJsonParse<any>(lockedStage[0].getAttribute("champion-rewards-tooltip"), null)
                    : null;
                if (isEventGirlAvailableOnLockedStage(parsedLockedStage, targetGirlIds)) {
                    champion.timer = 0;
                }
            }
            championMap.push(champion);
        });
        return championMap;
    }

    static async doChampionStuff()
    {
        var page=getPage();
        if (page==ConfigHelper.getHHScriptVars("pagesIDChampionsPage"))
        {
            const champTeamId = Number(getHHVars('championData.champion.id'));
            logHHAuto('on champion ' + champTeamId +' page');
            if ($('button[rel=perform].blue_button_L').length==0)
            {
                logHHAuto('Something is wrong!');
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                return true;
            }
            else
            {
                // champion-healing-tooltip='{"amount":"1,123,123","impression_info":"9,123,123/99,999,999"}'
                // champion-healing-tooltip='{"impression_info":"0/99,999,999"}'
                const tooltipData = $('.stage-progress-bar-wrapper[champion-healing-tooltip]').attr('champion-healing-tooltip') || '{"impression_info":"0/1"}';
                const impressionDone = ((safeJsonParse<any>(tooltipData, {})).impression_info || '0/1').split('/')[0] || '0';
                var TCount=Number($('div.input-field > span')[1].innerText.split(' / ')[1]);
                var ECount= QuestHelper.getEnergy();
                logHHAuto("T:"+TCount+" E:"+ECount+" "+(getStoredValue(HHStoredVarPrefixKey+SK.autoChampsUseEne) ==="true")+" Imp:"+impressionDone);
                if ( TCount==0)
                {
                    logHHAuto("No tickets!");
                    const nextTime = randomInterval(3600, 4000);
                    setTimer('nextChampionTime', nextTime);
                    if (getStoredValue(HHStoredVarPrefixKey+SK.autoClubChamp) ==="true") {
                        // no ticket for both
                        setTimer('nextClubChampionTime', nextTime);
                    }
                    return false;
                }
                else
                {
                    if (impressionDone == 0 && await buildTeamBeforeFight("champ_" + champTeamId,
                        (labelId) => getTextForUI(labelId, "elementText"), (labelId) => getTextForUI(labelId, "tooltip"))) {
                        return true;
                    }
                    if (!acquirePostMutex('champion:useTicket')) {
                        logHHAuto('Champion: another POST in flight, deferring ticket use');
                        return true;
                    }
                    logHHAuto("Using ticket");
                    await clickAndSettle($('button[rel=perform].blue_button_L'), 'Champion: ticket');
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDChampionsMap"));
                    return true;
                }
            }
        }
        else if (page==ConfigHelper.getHHScriptVars("pagesIDChampionsMap"))
        {
            logHHAuto('on champion map');

            const championMap = Champion.getChampionListFromMap();
            const autoChampsForceStartEventGirl = getStoredValue(HHStoredVarPrefixKey+SK.autoChampsForceStartEventGirl) === "true";
            const autoChampsEventGirls = readEventChampionGirls();
            const autoChampsForceStart = getStoredValue(HHStoredVarPrefixKey+SK.autoChampsForceStart) === "true";

            for (let i=0;i<championMap.length;i++)
            {
                const OnTimer= championMap[i].timer > 0;
                let autoChampGirlInEvent = false;
                let autoChampGirlOnChamp = false;
                const autoChampGirlsIds:number[] = [];
                let autoChampGirlsEventsID;
                if (autoChampsForceStartEventGirl)
                {
                    for (let ec=autoChampsEventGirls.length;ec>0;ec--)
                    {
                        const idArray = Number(ec)-1;
                        if ( Number(autoChampsEventGirls[idArray].champ_id) === i+1)
                        {
                            autoChampGirlInEvent = true;
                            autoChampGirlsIds.push(Number(autoChampsEventGirls[idArray].girl_id));
                            autoChampGirlsEventsID=autoChampsEventGirls[idArray].event_id;
                        }
                    }
                    const firstLockedLevelOfChampRequest ='a.champion-lair[href*=' + Number(i+1) +'] .stage-icon.locked';
                    if ( autoChampGirlInEvent && $(firstLockedLevelOfChampRequest).length > 0 )
                    {
                        const firstLockedLevelOfChamp = $(firstLockedLevelOfChampRequest)[0].getAttribute("champion-rewards-tooltip");
                        const parsedFirstLockedLevelOfChamp = safeJsonParse<any>(firstLockedLevelOfChamp, null);
                        if
                            (
                                parsedFirstLockedLevelOfChamp !== null
                                && parsedFirstLockedLevelOfChamp.stage.girl_shards
                                && parsedFirstLockedLevelOfChamp.stage.girl_shards.length > 0
                            )
                        {
                            for (let girlIt = 0;girlIt < parsedFirstLockedLevelOfChamp.stage.girl_shards.length; girlIt++)
                            {
                                if (autoChampGirlsIds.includes(parsedFirstLockedLevelOfChamp.stage.girl_shards[girlIt].id_girl) )
                                {
                                    autoChampGirlOnChamp = true;
                                }
                            }
                            if (! autoChampGirlOnChamp)
                            {
                                logHHAuto("Seems Girl is no more available at Champion "+Number(i+1)+". Going to event page.");
                                visitEvent(autoChampGirlsEventsID);
                                return true;
                            }
                        }
                    }

                }
                const eventGirlForced=autoChampGirlOnChamp;
                logHHAuto("Champion "+(i+1)+" ["+championMap[i].impression+"]"
                    +(championMap[i].started?" Started;":" Not started;")
                    +(autoChampsForceStart?" Force start;":" Not force start;")
                    +(OnTimer?" on timer;":" not on timer;")
                    +(championMap[i].inFilter?" Included in filter;":" Excluded from filter;")
                    +(eventGirlForced?" Forced for event":" Not event forced"));

                if ((championMap[i].started || eventGirlForced || autoChampsForceStart) && !OnTimer && championMap[i].inFilter)
                {
                    logHHAuto("Let's do him!");
                    gotoPage('/champions/'+Number(i+1));
                    return true;
                }
            }

            logHHAuto("No good candidate");
            Champion.findNextChamptionTime(championMap);
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            return false;
        }
        else
        {
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDChampionsMap"));
            return true;
        }
    }

    static findNextChamptionTime(championMap: ChampionModel[] | undefined = undefined) {
        if (getPage() == ConfigHelper.getHHScriptVars("pagesIDChampionsMap")) {
            const autoChampsForceStart = getStoredValue(HHStoredVarPrefixKey+SK.autoChampsForceStart) === "true";

            if (championMap == undefined) {
                championMap = Champion.getChampionListFromMap();
            }

            const { minTime, minTimeEnded } = decideNextChampionTime(championMap, autoChampsForceStart);

            //fetching min
            let nextChampionTime: number;

            logHHAuto('minTimeEnded: ' + minTimeEnded + ', minTime:' + minTime);
            if (minTime === -1 && minTimeEnded === -1)
            {
                nextChampionTime = randomInterval(3600, 4000);
            }
            else if (minTime === -1)
            {
                logHHAuto('Champion ended, next time: ' + minTimeEnded);
                nextChampionTime = randomInterval(minTimeEnded, 180 + minTimeEnded);
            }
            else
            {
                logHHAuto('Champion next time: ' + minTime);
                const maxTime = minTime > 0 ? 180 + minTime : 0.5;
                nextChampionTime = randomInterval(minTime, maxTime);
            }
            Champion._setTimer(nextChampionTime);
        }
    }

    /**
     *
     * @param {number} nextChampionTime
     * @private
     */
    static _setTimer(nextChampionTime: number): void {
        if (getStoredValue(HHStoredVarPrefixKey+SK.autoClubChamp) === "true"
            && getStoredValue(HHStoredVarPrefixKey+SK.autoChampAlignTimer) === "true"
            && getStoredValue(HHStoredVarPrefixKey+TK.clubChampLimitReached) !== "true")
            {
            const champClubTimeLeft = getSecondsLeft('nextClubChampionTime');
            if(nextChampionTime > 10 && champClubTimeLeft < 1200 && nextChampionTime < 1200) { // align settings
                // 20 min for standard wait time
                nextChampionTime = Math.max(nextChampionTime, champClubTimeLeft);
            }
        }
        setTimer('nextChampionTime', nextChampionTime);
    }
}
