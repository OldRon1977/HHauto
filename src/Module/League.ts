// League.ts -- Automates league fights: opponent selection and the fight itself.
//
// Leagues are the primary PvP mode. This module manages fight energy and picks
// the opponent. The opponent list of the leaderboard page, with the chances to
// win on it, is features/league/; the simulation and the stored list come from
// there. Supports both regular and boosted fights.
//
// Depends on: features/league/ (simulation, stored list), League.pure.ts (fight decision, promotion zone)
// Used by: Service/AutoLoop.ts, Service/AutoLoopPageHandlers.ts, Service/InfoService.ts and others
//
import { ConfigHelper } from "../game/ConfigHelper";
import { getHero, HeroHelper } from "../game/HeroHelper";
import { getHHVars } from "../game/gameVars";
import { readLeagueTier } from "../game/pageData";
import { getTextForUI } from "../Helper/LanguageHelper";
import { NumberHelper } from "../core/NumberHelper";
import { getPage } from "../game/PageHelper";
import { RewardHelper } from "../Helper/RewardHelper";
import { getStoredValue, setStoredValue } from "../core/storage/storage";
import { convertTimeToInt } from "../game/timerText";
import { getTimeLeft } from "../mechanics/timeLeft";
import { randomInterval } from "../core/random";
import { checkTimer, setTimer } from "../core/timers/timers";
import { pInfoRow } from "../core/pInfoRow";
import { queryStringGetParam } from "../game/UrlHelper";
import { decideShouldFight, ShouldFightState, leaguePromotionCutoff } from './League.pure';
import { kickAutoLoop } from "../core/scheduler/autoLoopKick";
import { addNutakuSession, gotoPage, safeReload } from "../game/PageNavigationService";
import { isAnyNormalBoosterActive } from "../mechanics/equippedBoosters";
import { blockPlannedSpending, readPlannedSpending } from "../mechanics/paranoiaSpendings";
import { logHHAuto } from "../core/log/log";
import { isFeatureUnlocked } from "../mechanics/featureGate";
import { getHHAjax } from "../game/ajax";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { BDSMSimu } from "../mechanics/BDSMSimu";
import { KKLeagueOpponent } from "../game/types/KKLeagueOpponent";
import type { LeagueOpponent } from "../features/league/decide";
import { countAvailableFights, readOpponentList, saveOpponentList, simulateOpponent } from "../features/league/read";
import { LEAGUE_SORT } from "./LeagueSortModes";

export class LeagueHelper {

    static SORT_DISPLAYED = LEAGUE_SORT.DISPLAYED;
    static SORT_POWER = LEAGUE_SORT.POWER;
    static SORT_POWERCALC = LEAGUE_SORT.POWERCALC;

    /* get time in sec */
    static getLeagueEndTime(){
        let league_end = -1;
        const league_end_in = $('#leagues .league_end_in .timer span[rel="expires"]').text();
        if(league_end_in !== undefined && league_end_in !== null && league_end_in.length > 0)
        {
            league_end = Number(convertTimeToInt(league_end_in));
        }
        return league_end;
    }
    static getLeagueCurrentLevel()
    {
        if(readLeagueTier() === undefined)
        {
            kickAutoLoop(Number(getStoredValue(HHStoredVarPrefixKey+TK.autoLoopTimeMili)))
        }
        return readLeagueTier();
    }
    static getEnergy() {
        return Number(getHHVars('Hero.energies.challenge.amount'));
    }

    static getEnergyMax() {
        return Number(getHHVars('Hero.energies.challenge.max_regen_amount'));
    }

    static isEnabled(){
        return isFeatureUnlocked('league');
    }

    static isAutoLeagueActivated(){
        return getStoredValue(HHStoredVarPrefixKey+SK.autoLeagues) === "true" && LeagueHelper.isEnabled();
    }

    static getPinfo() {
        const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoLeaguesThreshold)) || 0;
        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoLeaguesRunThreshold)) || 0;

        const boostLimited = getStoredValue(HHStoredVarPrefixKey+SK.autoLeaguesBoostedOnly) === "true" && !isAnyNormalBoosterActive();
        let label = getTextForUI("autoLeaguesTitle","elementText")+' ' + LeagueHelper.getEnergy()+'/'+LeagueHelper.getEnergyMax();
        if (runThreshold > 0) {
            label += ' ('+threshold+'<'+LeagueHelper.getEnergy()+'<='+runThreshold+')';
        }
        if (boostLimited) {
            label += ' ' + getTextForUI("boostMissing","elementText");
        }
        const waiting = runThreshold > 0 && LeagueHelper.getEnergy() < runThreshold;
        const value = waiting ? getTextForUI("waitRunThreshold","elementText") : getTimeLeft('nextLeaguesTime');
        return pInfoRow(label, value, boostLimited
            ? { style: 'color:red!important;', title: getTextForUI("boostMissing","elementText") }
            : {});
    }

    static isTimeToFight(){
        const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoLeaguesThreshold)) || 0;
        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoLeaguesRunThreshold)) || 0;
        const humanLikeRun = getStoredValue(HHStoredVarPrefixKey+TK.LeagueHumanLikeRun) === "true";
        const league_end = LeagueHelper.getLeagueEndTime();
        if (league_end > 0 && league_end <= (60*60)) {
            logHHAuto("Last League hour");
        }
        const energy = LeagueHelper.getEnergy();
        const paranoiaSpending = readPlannedSpending('challenge');
        const needBoosterToFight = getStoredValue(HHStoredVarPrefixKey+SK.autoLeaguesBoostedOnly) === "true";
        const haveBoosterEquiped = isAnyNormalBoosterActive();
        const timerExpired = checkTimer('nextLeaguesTime');
        // checkTimer returns true once the timer has run out; convert to the
        // numeric form the pure function expects (negative or zero = expired).
        const timerLeft = timerExpired ? 0 : 1;

        const state: ShouldFightState = {
            energy,
            threshold,
            runThreshold,
            humanLikeRun,
            timerLeft,
            paranoiaSpending,
            boosterRequired: needBoosterToFight,
            boosterEquipped: haveBoosterEquiped,
        };

        const energyAboveThreshold =
            (humanLikeRun && energy > threshold) ||
            energy > Math.max(threshold, runThreshold - 1);

        if (timerExpired && energyAboveThreshold && needBoosterToFight && !haveBoosterEquiped) {
            logHHAuto('Time for league but no booster equipped');
        }

        return decideShouldFight(state);
    }

    static hasVanillaPowerColumn(): boolean{
        return $('.body-row .data-column[column="power"]').first().html() == $('.body-row .data-column[column="power"]').first().text()
    }

    static getLeagueOpponentListData(isFirstCall = true): LeagueOpponent[]
    { 
        const Data:LeagueOpponent[] = [];
        let opponent_id: any;
        let fightButton;
        let opponentsPowerList: any;

        const sortMode:string = getStoredValue(HHStoredVarPrefixKey + SK.autoLeaguesSortIndex);
        let usePowerCalc = sortMode === LeagueHelper.SORT_POWERCALC;
        const debugEnabled = getStoredValue(HHStoredVarPrefixKey+TK.Debug)==='true';
        if (debugEnabled) logHHAuto(`Storting method: ${sortMode}`);
        const hasScriptChangedPowerBefore = !LeagueHelper.hasVanillaPowerColumn();
        if (hasScriptChangedPowerBefore) logHHAuto('Power columned changed from vanilla game, can be HH++ BDSM or other script');

        const tableRow = $(".data-list .data-row.body-row");

        logHHAuto('Number of player in league:' + tableRow.length + '. Number of opponent not fought in league:' + $('.data-list .data-row.body-row a').length);

        const opponents_list = getHHVars("opponents_list");
        let heroFighter: any;
        if (usePowerCalc) {
            opponentsPowerList = readOpponentList()

            try {
                heroFighter = opponents_list?.find((el: any) => el.player.id_fighter == HeroHelper.getPlayerId()).player
            } catch (error) {
                logHHAuto('Error, falback to not use powercalc');
                if(debugEnabled) logHHAuto(error);
                usePowerCalc = false;
            }
        }

        let opponentsPowerListChanged = false;
        let canUseSimu = usePowerCalc && !!opponents_list && !!heroFighter;
        tableRow.each(function()
        {
            fightButton = $('a', $(this));
            if(fightButton.length > 0) {
                opponent_id = queryStringGetParam(new URL(fightButton.attr("href") as string,window.location.origin).search, 'id_opponent');

                let leagueOpponent;
                if(opponentsPowerList && opponentsPowerList.opponentsList.length > 0) {
                    try{
                        leagueOpponent = opponentsPowerList.opponentsList.find((el: any) => el.opponent_id == opponent_id);
                    }catch{
                        logHHAuto("Error when getting oppo " + opponent_id +" from storage");
                    }
                }
                if(!leagueOpponent) {
                    let expectedPoints = 0;
                    const opponents: KKLeagueOpponent = opponents_list.find((el: any) => el.player.id_fighter == opponent_id)
                    let simu:BDSMSimu = {} as any;
                    if(canUseSimu) {
                        try{
                            simu = simulateOpponent(heroFighter, opponents);
                            expectedPoints = Number(NumberHelper.nRounding(simu.expectedValue, 1, -1));
                        }catch{
                            logHHAuto("Error in simu for oppo " + opponent_id +", falback to not use powercalc");
                            canUseSimu = false;
                        }
                    }

                    leagueOpponent = {
                        opponent_id,
                        nickname: $('.nickname', $(this)).text(),
                        power: opponents.power,
                        simuPoints: expectedPoints,
                        simu,
                    };

                    if (opponentsPowerList && opponentsPowerList.opponentsList) {
                        opponentsPowerList.opponentsList.push(leagueOpponent);
                        opponentsPowerListChanged = true;
                    }
                }
                Data.push(leagueOpponent);
            }
        });

        if(opponentsPowerListChanged) {
            logHHAuto('Save updated opponent list for later');
            saveOpponentList(opponentsPowerList);
        }

        const hasScriptChangedPowerAfter = !LeagueHelper.hasVanillaPowerColumn();
        if (!hasScriptChangedPowerBefore && hasScriptChangedPowerAfter) {
            if(isFirstCall) {
                logHHAuto('User script edited power column during computation, try again');
                return LeagueHelper.getLeagueOpponentListData(false);
            }else {
                logHHAuto('User script edited power column during computation twice, stop');
                return [];
            }
        }

        if (canUseSimu) { // sortMode === LeagueHelper.SORT_POWERCALC
            Data.sort((a,b) => (b.simuPoints > a.simuPoints) ? 1 : ((a.simuPoints > b.simuPoints) ? -1 : 0)); // sort by higher score
        } else if (sortMode === LeagueHelper.SORT_POWER){
            Data.sort((a, b) => {
                const aValue =  Math.abs(26 - a.power);
                const bValue =  Math.abs(26 - b.power);
                return (aValue > bValue) ? 1 : ((bValue > aValue) ? -1 : 0)
            }); // sort by lower power
        } // sortMode === LeagueHelper.SORT_DISPLAYED // No sorting, keep html order
        if (usePowerCalc) {
            logHHAuto('Save opponent list for later');
            saveOpponentList({expirationDate:opponentsPowerList.expirationDate,opponentsList:Data});
        }
        return Data;
    }

    static doLeagueBattle() {
        try{
        // Confirm if on correct screen.
        const currentPower = LeagueHelper.getEnergy();
        const leagueThreshold = Number(getStoredValue(HHStoredVarPrefixKey+SK.autoLeaguesThreshold));
        const debugEnabled = getStoredValue(HHStoredVarPrefixKey+TK.Debug)==='true';
        let leagueScoreSecurityThreshold = getStoredValue(HHStoredVarPrefixKey+SK.autoLeaguesSecurityThreshold);
        if (leagueScoreSecurityThreshold) {
            leagueScoreSecurityThreshold = Number(leagueScoreSecurityThreshold);
        }else{
            leagueScoreSecurityThreshold = 40;
        }

        var page = getPage();
        const Hero=getHero();
        if(page===ConfigHelper.getHHScriptVars("pagesIDLeagueBattle"))
        {
            // On the battle screen: GenericBattle.doBattle handles it.
        }
        else if(page === ConfigHelper.getHHScriptVars("pagesIDLeaderboard"))
        {
            logHHAuto("On leaderboard page.");
            if (getStoredValue(HHStoredVarPrefixKey+SK.autoLeaguesCollect) === "true")
            {
                if ($('#leagues .forced_info button[rel="claim"]').length >0)
                {
                    $('#leagues .forced_info button[rel="claim"]').trigger('click'); //click reward
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDLeaderboard"))
                }
            }

            logHHAuto('parsing enemies');
            var Data=LeagueHelper.getLeagueOpponentListData();
            const league_end = LeagueHelper.getLeagueEndTime();

            if(currentPower < 1 && Data.length > 0)
            {
                logHHAuto("No power for leagues.");
                //prevent paranoia to wait for league
                blockPlannedSpending('challenge');
                const next_refresh = getHHVars('Hero.energies.challenge.next_refresh_ts')
                setTimer('nextLeaguesTime', randomInterval(next_refresh+10, next_refresh + 3*60));
                return;
            }

            if (Data.length==0)
            {
                logHHAuto('No valid targets!');
                //prevent paranoia to wait for league
                blockPlannedSpending('challenge');
                if ($('#leagues .forced_info').length > 0) {
                    setTimer('nextLeaguesTime', randomInterval(30*60, 35*60));
                } else {
                    logHHAuto('Set timer to league ends.');
                    setTimer('nextLeaguesTime', randomInterval(league_end - 5*60, league_end));
                }
            }
            else
            {
                var getPlayerCurrentLevel = LeagueHelper.getLeagueCurrentLevel();

                if (isNaN(getPlayerCurrentLevel as number))
                {
                    logHHAuto("Could not get current Rank, stopping League.");
                    //prevent paranoia to wait for league
                    blockPlannedSpending('challenge');
                    setTimer('nextLeaguesTime', randomInterval(30*60, 35*60));
                    return;
                }
                var currentRank = Number($('.data-list .data-row.body-row.player-row .data-column[column="place"]').text());
                var currentScore = Number($('.data-list .data-row.body-row.player-row .data-column[column="player_league_points"]').text().replace(/\D/g, ''));
                const leagueTargetValue = Number(getStoredValue(HHStoredVarPrefixKey+SK.autoLeaguesSelectedIndex))+1;
                if (leagueTargetValue < Number(getPlayerCurrentLevel))
                {
                    var totalOpponents = Number($('.data-list .data-row.body-row').length)+1;
                    var maxDemote = 0;
                    if (screen.width < 1026)
                    {
                        totalOpponents = totalOpponents+1;
                    }
                    var rankDemote = totalOpponents - 14;
                    if (currentRank > (totalOpponents - 15))
                    {
                        rankDemote = totalOpponents - 15;
                    }
                    logHHAuto("Current league above target ("+Number(getPlayerCurrentLevel)+"/"+leagueTargetValue+"), needs to demote. max rank : "+rankDemote+"/"+totalOpponents);
                    const getRankDemote = $(".data-list .data-row.body-row .data-column[column='place']:contains("+rankDemote+")").filter(function()
                                                                                                                {
                        return Number($(this).text().trim()) === rankDemote;
                    });
                    if (getRankDemote.length > 0 )
                    {
                        maxDemote = Number( $(".data-column[column='player_league_points']", getRankDemote.parent()).text().replace(/\D/g, ''));
                    }
                    else
                    {
                        maxDemote = 0;
                    }

                    logHHAuto("Current league above target ("+Number(getPlayerCurrentLevel)+"/"+leagueTargetValue+"), needs to demote. Score should not be higher than : "+maxDemote);
                    if ( currentScore + leagueScoreSecurityThreshold >= maxDemote )
                    {
                        if (league_end <= (60*60)) {
                            logHHAuto("Can't do league as could go above demote, as last hour setting timer to 5 mins"); 
                            setTimer('nextLeaguesTime', randomInterval(5*60, 8*60));
                        } else {
                            logHHAuto("Can't do league as could go above demote, setting timer to 30 mins");
                            setTimer('nextLeaguesTime', randomInterval(30*60, 35*60));
                        }
                        //prevent paranoia to wait for league
                        blockPlannedSpending('challenge');
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                        return;
                    }
                }

                const leagues = ConfigHelper.getHHScriptVars("leaguesList");
                var maxStay = -1
                var maxLeague = $("div.tier_icons img").length;
                if ( maxLeague === undefined )
                {
                    maxLeague = leagues.length;
                }

                if (leagueTargetValue === Number(getPlayerCurrentLevel) && leagueTargetValue < maxLeague)
                {
                    // Promotion zone (Kinkoid rule, March 2026): the higher of
                    // the top 15% of the bracket or the top 20. Derived from the
                    // bracket size so it stays correct for larger brackets;
                    // hard-coding 20 was only right for ~100-player brackets.
                    const bracketSize = $(".data-list .data-row.body-row").length;
                    const promotionCount = leaguePromotionCutoff(bracketSize);
                    var rankStay = promotionCount + 1;
                    if (currentRank > promotionCount)
                    {
                        rankStay = promotionCount;
                    }
                    logHHAuto("Current league is target ("+Number(getPlayerCurrentLevel)+"/"+leagueTargetValue+"), needs to stay. Promotion cutoff (higher of 15%/top20): "+promotionCount+", max rank : "+rankStay);
                    const getRankStay = $(".data-list .data-row.body-row .data-column[column='place']:contains("+rankStay+")").filter(function()
                                                                                                            {
                        return Number($(this).text().trim()) === rankStay;
                    });
                    if (getRankStay.length > 0 )
                    {
                        maxStay = Number( $(".data-column[column='player_league_points']", getRankStay.parent()).text().replace(/\D/g, ''));
                    }
                    else
                    {
                        maxStay = 0;
                    }

                    logHHAuto("Current league is target ("+Number(getPlayerCurrentLevel)+"/"+leagueTargetValue+"), needs to stay. Score should not be higher than : "+maxStay);
                    if ( currentScore + leagueScoreSecurityThreshold >= maxStay && getStoredValue(HHStoredVarPrefixKey+SK.autoLeaguesAllowWinCurrent) !== "true")
                    {
                        logHHAuto("Can't do league as could go above stay, setting timer to 30 mins");
                        setTimer('nextLeaguesTime', randomInterval(30*60, 35*60));
                        //prevent paranoia to wait for league
                        blockPlannedSpending('challenge');
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                        return;
                    }
                }
                logHHAuto(Data.length+' valid targets!');
                setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
                logHHAuto("setting autoloop to false");

                const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoLeaguesRunThreshold)) || 0;
                if (runThreshold > 0) {
                    setStoredValue(HHStoredVarPrefixKey+TK.LeagueHumanLikeRun, "true");
                }
                const nextOpponent: LeagueOpponent = Data[0];
                const opponents_list = getHHVars("opponents_list");
                const opponentDataFromList: KKLeagueOpponent = opponents_list?.find((obj: any) => obj.player.id_fighter == nextOpponent.opponent_id);
                if (debugEnabled && opponentDataFromList) logHHAuto("opponentDataFromList ", JSON.stringify(opponentDataFromList));
                if (!opponentDataFromList) logHHAuto(`ERROR opponent ${nextOpponent.opponent_id} not found in JS list`);

                logHHAuto(`Going to fight ${nextOpponent.nickname} (${nextOpponent.opponent_id}) with power ${nextOpponent.power}. Can fight: ${opponentDataFromList?.can_fight}`);
                if (debugEnabled) logHHAuto(JSON.stringify(nextOpponent));
                // change referer
                window.history.replaceState(null, '', addNutakuSession(ConfigHelper.getHHScriptVars("pagesURLLeaguPreBattle") + '?id_opponent=' + nextOpponent.opponent_id) as string);

                const numberOfFightAvailable = countAvailableFights(opponentDataFromList)
                let numberOfBattle = 1;
                if(numberOfFightAvailable > 1 && currentPower >= (numberOfFightAvailable + leagueThreshold)){
                    if(maxStay > 0 && currentScore + ( numberOfFightAvailable * leagueScoreSecurityThreshold) >= maxStay) logHHAuto('Can\'t do '+numberOfFightAvailable+' fights in league as could go above stay');
                    else numberOfBattle = numberOfFightAvailable;
                }
                logHHAuto("Going to fight " + numberOfBattle + " times (Number fights available from opponent:" + numberOfFightAvailable + ")");

                // Schedule the next league fight *before* triggering
                // the battle. Three cases:
                //
                //   a) Energy left after this batch (currentPower minus
                //      numberOfBattle > 0): set a short cool-down (60-120s)
                //      so the pipeline picks the next opponent on the
                //      following tick. Without this branch the user-visible
                //      bug returns: e.g. 4 challenge tokens against a
                //      2-fight opponent burned 2 tokens, then the timer
                //      jumped to next_refresh_ts (~36 min) and the 2
                //      remaining tokens sat unused for half an hour.
                //
                //   b) Energy fully spent and the server reported a refresh
                //      timestamp: wait for next_refresh_ts plus a small
                //      jitter window. This is the same idiom Pantheon /
                //      Season / PentaDrill use.
                //
                //   c) Energy fully spent but next_refresh_ts is 0 (energy
                //      capped, no pending refresh): fall back to a 15-17 min
                //      timer.
                //
                // Setting the timer *before* the battle trigger keeps two
                // properties: it survives the safeReload() in the multi-battle
                // AJAX callback, because storage is re-read on bundle boot, and
                // the popup info never reads "No timer".
                const nextRefreshTs = getHHVars('Hero.energies.challenge.next_refresh_ts');
                const remainingPower = currentPower - numberOfBattle;
                if (remainingPower > 0) {
                    // Short cool-down so the next AutoLoop tick can pick
                    // the next opponent. The user expectation is "open
                    // league, fight all 15 battles in a row" which is
                    // how a human would do it. The minIntervalMs of the
                    // handleLeague block is aligned to this value so the
                    // block scheduler does not silently extend the gap.
                    setTimer('nextLeaguesTime', randomInterval(2, 5));
                } else if (nextRefreshTs === 0) {
                    setTimer('nextLeaguesTime', randomInterval(15 * 60, 17 * 60));
                } else {
                    setTimer('nextLeaguesTime', randomInterval(nextRefreshTs + 10, nextRefreshTs + 180));
                }

                if(numberOfBattle <= 1) {
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDLeagueBattle"),{number_of_battles:1,id_opponent:nextOpponent.opponent_id});
                } else {
                    var params1: Record<string, unknown> = {
                        action: "do_battles_leagues",
                        id_opponent: nextOpponent.opponent_id,
                        number_of_battles: numberOfBattle
                    };
                    params1 = addNutakuSession(params1) as Record<string, unknown>;
                    getHHAjax()!(params1, function(data: any) {
                        // change referer
                        window.history.replaceState(null, '', addNutakuSession(ConfigHelper.getHHScriptVars("pagesURLLeaderboard")) as string);

                        RewardHelper.closeRewardPopupIfAny();

                        // C1: route through safeReload so any in-flight
                        // game AJAX gets to settle before the URL change
                        // cancels open XHRs (issue #1598).
                        safeReload();
                        Hero.updates(data.hero_changes);
                    });
                }
                
            }
        }
        else
        {
            // Switch to the correct screen, but only when no other
            // classic AutoLoop handler is currently working. Pipeline
            // handlers have no lastActionPerformed guard, so without
            // this check the league chain would navigate to the
            // leaderboard while e.g. Quest is still on its own page,
            // producing a leaderboard<->quest ping-pong loop
            // (issue #1664). Skip silently; the block's minInterval
            // cool-down retries on the next eligible tick.
            const lastActionPerformed = getStoredValue(HHStoredVarPrefixKey + TK.lastActionPerformed);
            if (lastActionPerformed !== undefined
                && lastActionPerformed !== "none"
                && lastActionPerformed !== "league")
            {
                logHHAuto("Skip switching to leagues screen, busy with: " + lastActionPerformed);
                return;
            }
            logHHAuto("Switching to leagues screen.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDLeaderboard"));
            return;
        }
        } catch (err) {
            const { errName, message } = (err ?? {}) as any;
            logHHAuto(`Error do League: ${errName}, ${message}`);
            setTimer('nextLeaguesTime', randomInterval(30 * 60, 35 * 60));
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
        }
    }
}