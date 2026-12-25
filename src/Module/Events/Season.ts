// Season.ts -- Season (Kiss) game mode: automated fights, opponent selection,
// and energy tracking.
//
// The Season (also known as Kiss) mode is a PvP competition with its own
// energy system and ranking. This module selects opponents based on win
// probability (using BDSM calculations), manages season-specific energy,
// tracks timers, and handles fight automation within the seasonal ladder.
//
// Depends on: BDSMHelper (win probability), Season.pure.ts (parsing)
// Used by: Service/AutoLoop.ts, Service/AutoLoopPageHandlers.ts, Service/InfoService.ts and others
//
import { BDSMHelper, calculateBattleProbabilities } from "../../Helper/BDSMHelper";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getHero, HeroHelper } from "../../game/HeroHelper";
import { getHHVars } from "../../game/gameVars";
import { readArenaHero, readArenaOpponents, readSeasonSecondsLeft } from "../../game/pageData";
import { getTextForUI } from "../../Helper/LanguageHelper";
import { NumberHelper } from "../../core/NumberHelper";
import { getPage } from "../../game/PageHelper";
import { showTimeLeftOnHomeTile } from "../../mechanics/homeTileTimer";
import { countOpenRewards, showRewardsRecap } from "../../mechanics/rewardsRecap";
import { readRewardType } from "../../game/rewardSlot";
import { getStoredValue, getStoredArray, setStoredValue } from "../../core/storage/storage";
import { getLimitTimeBeforeEnd, collectAllDelay } from "../../mechanics/collectAllWindow";
import { getTimeLeft } from "../../mechanics/timeLeft";
import { nowMs } from "../../core/clock";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { checkTimer, getSecondsLeft, setTimer } from "../../core/timers/timers";
import { debugDate } from "../../core/timers/duration";
import { pInfoRow } from "../../core/pInfoRow";
import { addNutakuSession, gotoPage, safeNavigateHref, safeReload } from "../../game/PageNavigationService";
import { isAnyNormalBoosterActive } from "../../mechanics/equippedBoosters";
import { readPlannedSpending } from "../../mechanics/paranoiaSpendings";
import { logHHAuto } from "../../core/log/log";
import { getHHAjax } from "../../game/ajax";
import { safeJsonParse } from "../../core/json";
import { HHStoredVarPrefixKey } from "../../config/HHStoredVars";
import { POWER_CALC_IMAGES } from "../../core/images";
import { SK, TK } from "../../config/StorageKeys";
import { SeasonOpponent } from "../../model/SeasonOpponent";
import { LoveRaidManager } from "./LoveRaidManager";
import { isBlockedOnlyByMissingBooster, seasonGirlReward, SeasonGirlReward } from "./Season.pure";
import { chooseTargetOpponent } from "./SeasonTarget.pure";
import { PassHelper } from "../../Helper/PassHelper";

export class Season {
    static LAST_SEASON_LEVEL = 63;
    static MIN_MOJO_FIGHT = 8;
    static getRemainingTime(){
        const seasonTimer = readSeasonSecondsLeft();

        // eslint-disable-next-line eqeqeq -- intentional loose != to catch both null and undefined from the game global
        if ( seasonTimer != undefined && (getSecondsLeft("SeasonRemainingTime") === 0 || getStoredValue(HHStoredVarPrefixKey+TK.SeasonEndDate) === undefined) )
        {
            setTimer("SeasonRemainingTime",seasonTimer);
            // SeasonEndDate is a SECONDS epoch. showTimeLeftOnHomeTile relies on
            // this unit (see readEndAtSeconds there) -- do not switch to ms.
            setStoredValue(HHStoredVarPrefixKey+TK.SeasonEndDate,Math.ceil(nowMs()/1000)+seasonTimer);
        }
    }
    static displayRemainingTime()
    {
        showTimeLeftOnHomeTile({
            tile: "season",
            badgeId: "HHAutoSeasonTimer",
            otherBadgeId: "scriptSeasonTime",
            timer: "SeasonRemainingTime",
            readEndAtSeconds: () => getStoredValue(HHStoredVarPrefixKey+TK.SeasonEndDate),
        });
    }

    static getEnergy() {
        return Number(getHHVars('Hero.energies.kiss.amount'));
    }

    static getEnergyMax() {
        return Number(getHHVars('Hero.energies.kiss.max_regen_amount'));
    }

    static getTierLevel() {
        return Number($('#tier_indicator').text());
    }

    static getPinfo() {
        const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonThreshold)) || 0;
        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonRunThreshold)) || 0;

        const boostLimited = getStoredValue(HHStoredVarPrefixKey+SK.autoSeasonBoostedOnly) === "true" && !isAnyNormalBoosterActive();
        const isMaxTierSet = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonMaxTier) === "true";
        const maxTierNb = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonMaxTierNb) || Season.LAST_SEASON_LEVEL;

        let label = getTextForUI("autoSeasonTitle","elementText")+' '+Season.getEnergy()+'/'+Season.getEnergyMax();
        if (runThreshold > 0) {
            label += ' ('+threshold+'<'+Season.getEnergy()+'<='+runThreshold+')';
        }
        if (isMaxTierSet) {
            label += ' [≤T' + maxTierNb + ']';
        }
        if (boostLimited) {
            label += ' ' + getTextForUI("boostMissing","elementText");
        }

        let value: string;
        if (runThreshold > 0 && Season.getEnergy() < runThreshold) {
            value = getTextForUI("waitRunThreshold","elementText");
        } else {
            const timeLeft = getTimeLeft('nextSeasonTime');
            value = timeLeft;
            if (isMaxTierSet && timeLeft === "Time's up!") {
                value += ' (Max Tier ' + maxTierNb + ')';
            }
        }
        return pInfoRow(label, value, boostLimited
            ? { style: 'color:red!important;', title: getTextForUI("boostMissing","elementText") }
            : {});
    }

    static isTimeToFight() {
        const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonThreshold)) || 0;
        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonRunThreshold)) || 0;
        const humanLikeRun = getStoredValue(HHStoredVarPrefixKey+TK.SeasonHumanLikeRun) === "true";

        const energyAboveThreshold = humanLikeRun && Season.getEnergy() > threshold || Season.getEnergy() > Math.max(threshold, runThreshold-1);
        const paranoiaSpending = Season.getEnergy() > 0 && readPlannedSpending('kiss') > 0;
        const needBoosterToFight = getStoredValue(HHStoredVarPrefixKey+SK.autoSeasonBoostedOnly) === "true";
        const haveBoosterEquiped = isAnyNormalBoosterActive();

        if(checkTimer('nextSeasonTime') && energyAboveThreshold && needBoosterToFight && !haveBoosterEquiped) {
            logHHAuto('Time for season but no booster equipped');
        }

        return (checkTimer('nextSeasonTime') && energyAboveThreshold && (needBoosterToFight && haveBoosterEquiped || !needBoosterToFight)) || paranoiaSpending;
    }

    /**
     * True when isTimeToFight() is false for exactly one reason: a booster
     * is required (autoSeasonBoostedOnly) and none is equipped, while auto-
     * equip (Setting_autoEquipBoosters) is on to fix that shortly on its
     * own. Pipeline.config.ts uses this to arm a short retry timer instead
     * of the long "wait for energy" one in that specific case (issue:
     * season waited ~16 min for a booster that auto-equip supplied ~2 min
     * later).
     */
    static isBlockedOnlyByMissingBooster() {
        const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonThreshold)) || 0;
        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonRunThreshold)) || 0;
        const humanLikeRun = getStoredValue(HHStoredVarPrefixKey+TK.SeasonHumanLikeRun) === "true";

        const energyAboveThreshold = humanLikeRun && Season.getEnergy() > threshold || Season.getEnergy() > Math.max(threshold, runThreshold-1);
        const needBoosterToFight = getStoredValue(HHStoredVarPrefixKey+SK.autoSeasonBoostedOnly) === "true";
        const haveBoosterEquipped = isAnyNormalBoosterActive();
        const autoEquipBoostersEnabled = getStoredValue(HHStoredVarPrefixKey+SK.autoEquipBoosters) === "true";

        return isBlockedOnlyByMissingBooster({
            timerExpired: checkTimer('nextSeasonTime'),
            energyAboveThreshold,
            needBoosterToFight,
            haveBoosterEquipped,
            autoEquipBoostersEnabled,
        });
    }

    /**
     * Simulates the three opponents, marks them on the page and returns the
     * one to fight: an opponent id, -1 when none is chosen, -2 when three
     * reds are to be paid away. `forTarget` picks by the season target's rule
     * (SeasonTarget.pure.ts) instead of the season settings.
     */
    static async moduleSimSeasonBattle(autoRun=false, forTarget=false)
    {
        const dispalyPowerCalc = getStoredValue(HHStoredVarPrefixKey + SK.seasonDisplayPowerCalc) === "true";
        const debugEnabled = getStoredValue(HHStoredVarPrefixKey + TK.Debug) === 'true';
        if (!autoRun && !dispalyPowerCalc) {
            if (debugEnabled) logHHAuto("Auto season : Display power calc is disabled, not simulating fight.");
            return -1;
        }
        const hero_data = readArenaHero();
        const opponentDatas = readArenaOpponents();
        let doDisplay=false;
        const seasonOpponents:SeasonOpponent[]=[];
        // The simulation loop iterates a fixed 0..2 over opponentDatas. If the
        // game served fewer than 3 opponents (season end, partial render, API
        // drift), opponentDatas[index].player throws and the whole mode fails
        // with an opaque "Could not display season score" message every tick.
        // Guard up front with a clear log instead.
        if (!Array.isArray(opponentDatas) || opponentDatas.length < 3) {
            logHHAuto(`Season : expected 3 opponents but got ${Array.isArray(opponentDatas) ? opponentDatas.length : 'none'}, skipping simulation.`);
            return -1;
        }
        try
        {
            // TODO update
            if ($("div.matchRatingNew img#powerLevelScouter").length !== 3)
            {
                doDisplay=true;
            }

            for (let index=0;index<3;index++)
            {
                const { player, opponent } = BDSMHelper.getBdsmPlayersData(hero_data, opponentDatas[index].player);
                const opponentBlock = $('.season_arena_opponent_container[data-opponent=' + opponentDatas[index].player?.id_fighter + ']');

                const simu = calculateBattleProbabilities(player, opponent, debugEnabled)

                seasonOpponents[index] = new SeasonOpponent(
                    opponentDatas[index].player?.id_fighter, 
                    opponent.name, 
                    Number($(".slot_victory_points .amount", opponentBlock).text()), // mojo
                    Number($(".slot_season_xp_girl .amount", opponentBlock).text()),
                    Number($(".slot_season_affection_girl .amount", opponentBlock).text()), 
                    simu
                );

                const seasonButton = $('.player-panel-buttons .opponent_perform_button_container .green_button_L.btn_season_perform', opponentBlock);
                seasonButton.contents().filter(function() {return this.nodeType===3;}).remove();
                seasonButton.find('span').remove();
                $('.energy_kiss_icn.kiss_icon_s', seasonButton).remove();

                if (doDisplay)
                {
                    seasonButton.prepend(`<div class="matchRatingNew ${simu.scoreClass}"><img id="powerLevelScouter" src=${POWER_CALC_IMAGES[simu.scoreClass]}>${NumberHelper.nRounding(100*simu.win, 2, -1)}%</div>`);
                }
                await sleep(randomInterval(10, 30)); // avoid blocking UI thread and let it update with new elements
            }

            var { numberOfReds, chosenIndex } = forTarget
                ? Season.getTargetOppo(seasonOpponents)
                : Season.getBestOppo(seasonOpponents, Season.getEnergy(), Season.getEnergyMax());
            const chosenID = chosenIndex >= 0 ? opponentDatas[chosenIndex].player?.id_fighter : chosenIndex;

            var price=Number($("div.opponents_arena button#refresh_villains").attr('price'));
            if (isNaN(price))
            {
                price = 12;
            }
            if (numberOfReds === 3 && getStoredValue(HHStoredVarPrefixKey+SK.autoSeasonPassReds) === "true" && HeroHelper.getKoban()>=price+Number(getStoredValue(HHStoredVarPrefixKey+SK.kobanBank)))
            {
                chosenIndex = -2;
            }

            $($('div.season_arena_opponent_container div.matchRatingNew')).append(`<img id="powerLevelScouterNonChosen">`);

            if (doDisplay && chosenIndex >= 0 && chosenIndex < 3)
            {
                try {
                    const opponentBlock = $('.season_arena_opponent_container[data-opponent=' + chosenID + ']');
                    $('.matchRatingNew #powerLevelScouterNonChosen', opponentBlock).remove();
                    $('div.matchRatingNew', opponentBlock).append(`<img id="powerLevelScouterChosen" src=${POWER_CALC_IMAGES.chosen}>`);
                }catch{
                    logHHAuto('Error when dispaly chosen opponent');
                }
            }

            return chosenIndex < 0 ? chosenIndex : chosenID;
        }
        catch(err)
        {
            logHHAuto("Catched error : Could not display season score : "+err);
            return -1;
        }
    }

    /**
     * The season target's pick: best chance to win, then most mojo. None of
     * the season settings apply -- the target overrules them. Reds are
     * counted the same way as in getBestOppo, so Pass 3 reds still works.
     */
    static getTargetOppo(seasonOpponents: SeasonOpponent[]) {
        const numberOfReds = seasonOpponents.filter(o => o.simu.scoreClass === 'minus').length;
        const chosenIndex = chooseTargetOpponent(seasonOpponents.map(o => ({ win: Number(o.simu.win), mojo: Number(o.mojo) })));
        return { numberOfReds, chosenIndex };
    }

    /**
     * Pays the arena for three new opponents and reloads. Kobans: the caller
     * checks Pass 3 reds and the koban reserve before.
     */
    static payForNewOpponents() {
        const Hero = getHero();
        const params = {
            namespace: 'h\\Season',
            class: 'Arena',
            action: 'arena_reload'
        };
        logHHAuto("Three red opponents, paying for refresh.");
        getHHAjax()!(params, function(data: any){
            Hero.update("hard_currency", data.hard_currency, false);
            // C1: route through safeReload so any in-flight
            // AJAX gets to settle before the URL change.
            safeReload();
        })
    }

    static getBestOppo(seasonOpponents: SeasonOpponent[], current_kisses=1, max_kisses=10) {
        var chosenIndex = -1;
        var chosenRating = -1;
        var chosenFlag = -1;
        var chosenMojo = -1;
        let currentExp:number;
        let currentAff:number;
        var currentFlag: any;
        var currentScore:number;
        var currentMojo:number;
        var numberOfReds = 0;
        let currentGains: any;
        const seasonEnded = Season.getTierLevel() > Season.LAST_SEASON_LEVEL;
        // Low points (#1360): which opponent wins the tie-break among equally
        // flagged ones. Off, the mode climbs and the most mojo wins it. On,
        // the same fight is picked for the fewest points: the flag order
        // (green over orange over red) is untouched, so the script still
        // fights what it can beat -- only the mojo comparison turns around,
        // in all three branches. Asked for by players who want many winnable
        // fights instead of a high rank, because the rank is what makes event
        // points and shards expensive later.
        const preferLowMojo = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonPreferLowMojo) === "true";
        const isMojoBetter = (candidate: number, chosen: number) => preferLowMojo ? candidate < chosen : candidate > chosen;

        for (let index = 0; index < 3; index++) {
            let isBetter = false;
            currentScore = Number(seasonOpponents[index].simu.win);
            currentFlag = seasonOpponents[index].simu.scoreClass;
            currentMojo = Number(seasonOpponents[index].mojo);
            currentExp = Number(seasonOpponents[index].exp);
            currentAff = Number(seasonOpponents[index].aff);
            switch (currentFlag) {
                case 'plus':
                    currentFlag = 1;
                    break;
                case 'close':
                    currentFlag = 0;
                    break;
                case 'minus':
                    currentFlag = -1;
                    numberOfReds++;
                    break;
            }
            if (chosenRating === -1 || chosenFlag < currentFlag) {
                isBetter = true;
                currentGains = currentAff + currentExp;
            }

            //same orange flag but better score
            else if (chosenFlag === currentFlag && currentFlag === 0 && chosenRating < currentScore) {
                isBetter = true;
            }
            else if (chosenFlag === currentFlag && currentFlag === -1) {
                //same red flag but better mojo
                if (isMojoBetter(currentMojo, chosenMojo)) {
                    isBetter = true;
                }
                // same red flag same mojo but better score
                else if (chosenMojo === currentMojo && currentScore > chosenRating) {
                    isBetter = true;
                }
            }
            else if (chosenFlag === currentFlag && currentFlag === 1 && !seasonEnded) {
                //same green flag but better mojo
                if (isMojoBetter(currentMojo, chosenMojo)) {
                    isBetter = true;
                }

                //same green flag same mojo but better gains
                else if (chosenMojo === currentMojo && currentGains < currentAff + currentExp) {
                    isBetter = true;
                    currentGains = currentAff + currentExp;
                }

                //same green flag same mojo same gains but better score
                else if (chosenMojo === currentMojo && currentGains === currentAff + currentExp && currentScore > chosenRating) {
                    isBetter = true;
                }
            }
            else if (chosenFlag === currentFlag && currentFlag === 1) {
                // End season
                if (currentScore > chosenRating) {
                    isBetter = true;
                }

                else if (currentScore === chosenRating && isMojoBetter(currentMojo, chosenMojo)) {
                    isBetter = true;
                    currentGains = currentAff + currentExp;
                }

                else if (currentScore === chosenRating && chosenMojo === currentMojo && currentGains < currentAff + currentExp) {
                    isBetter = true;
                    currentGains = currentAff + currentExp;
                }
            }
            if (isBetter) {
                chosenRating = currentScore;
                chosenFlag = currentFlag;
                chosenIndex = index;
                chosenMojo = currentMojo;
            }
        }
        // Skip low mojo waits for a richer opponent, low points asks for the
        // poorest one. Both at once would wait out nearly every round, so the
        // waiting stands down here and the menu greys the row out while low
        // points is on. The stored setting is left alone: turning low points
        // off brings it back.
        if (!preferLowMojo && getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonSkipLowMojo) === "true" && chosenMojo < Season.MIN_MOJO_FIGHT && !seasonEnded && current_kisses < (max_kisses-1) ) {
            chosenIndex = -1; // wait more mojo
        }
        return { numberOfReds, chosenIndex };
    }

    /**
     * The girl slot of one arena opponent, from the page's `opponents` list
     * (#1926). Preferred over isRewardSkinOnly: the page is rebuilt after
     * every fight, the stored love raids are not.
     */
    static getOpponentGirlReward(opponentId: number | string): SeasonGirlReward {
        const opponentDatas = readArenaOpponents();
        if (!Array.isArray(opponentDatas)) return "unknown";
        const opponent = opponentDatas.find(data => String(data?.player?.id_fighter) === String(opponentId));
        return seasonGirlReward(opponent?.rewards);
    }

    /**
     * True when every girl in the opponent's fight rewards is already fully
     * owned according to the parsed love-raid data, i.e. the displayed
     * girl reward can only be a skin. Falls back to false (treat the reward
     * as a girl) when the reward format or a girl is unknown or no season
     * raid data is stored, so stale raid data never blocks fights. Used only
     * when the page's opponent data carries no shard list.
     */
    static isRewardSkinOnly(dataRewardsList: string[]): boolean {
        const rewardGirls: { id_girl?: number | string }[] = [];
        for (const dataRewards of dataRewardsList) {
            const parsed = safeJsonParse<{ id_girl?: number | string }[]>(dataRewards, []);
            if (Array.isArray(parsed)) rewardGirls.push(...parsed);
        }
        if (rewardGirls.length === 0) return false;
        const seasonRaids = LoveRaidManager.getSeasonRaids();
        if (seasonRaids.length === 0) return false;
        return rewardGirls.every(rewardGirl => seasonRaids.some(raid =>
            Number(raid.id_girl) === Number(rewardGirl?.id_girl) && raid.girl_shards >= 100));
    }

    static async run(): Promise<any>{
        logHHAuto("Performing auto Season.");
        // Confirm if on correct screen.
        var page = getPage();
        if (page === ConfigHelper.getHHScriptVars("pagesIDSeasonArena"))
        {
            logHHAuto("On season arena page.");
            Season.stylesBattle();

            const isMaxTierSet = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonMaxTier) === "true";
            const maxTier = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonMaxTierNb) || Season.LAST_SEASON_LEVEL;
            const seasonFocus = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonFocus) || "off";
            const focusOnGirls = seasonFocus === "girl" || seasonFocus === "girlAndSkin";
            // "MT hard" on: max tier is a hard cap, no fight past it ever.
            // Off: a girl Season focus may keep fighting past max
            // tier while wanted girl rewards are available, and fights run
            // unfiltered while climbing below max tier.
            const maxTierHard = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonMaxTierHard) === "true";
            const maxTierReached = isMaxTierSet && Season.getTierLevel() >= maxTier;
            if (maxTierReached && (maxTierHard || !focusOnGirls)) {
                logHHAuto(`Max tier reached (${Season.getTierLevel()} >= ${maxTier}), not fighting anymore in season.`);
                setTimer('nextSeasonTime', randomInterval(30*60, 35*60));
                return true;
            }
            if (maxTierReached && focusOnGirls) {
                logHHAuto(`Max tier reached (${Season.getTierLevel()} >= ${maxTier}) but Season focus "${seasonFocus}" enabled and MT hard off, will check for event girls.`);
            }

            var chosenID = await Season.moduleSimSeasonBattle(true);
            if (chosenID === undefined || chosenID === null)
            {
                // Defensive wall (issue #1722): moduleSimSeasonBattle must return a
                // number (opponent id, -1 or -2). A null/undefined result means the
                // simulation did not run (e.g. a poisoned callItOnce wrapper). Retry
                // shortly instead of arming the 30 min "no opponent" timer.
                logHHAuto("Season : opponent simulation returned no result, retrying shortly.");
                setTimer('nextSeasonTime',randomInterval(5, 10));
                return false;
            }
            if (chosenID === -2 )
            {
                //change opponents and reload
                setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
                logHHAuto("setting autoloop to false");
                setTimer('nextSeasonTime',5);
                setTimeout(Season.payForNewOpponents,randomInterval(800,1600));
    
                return true;
            }
            else if (chosenID === -1 )
            {
                logHHAuto("Season : was not able to choose opponent.");
                setTimer('nextSeasonTime',randomInterval(30*60, 35*60));
            }
            else
            {
                const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonRunThreshold)) || 0;
                const opponentBlock = $('.season_arena_opponent_container[data-opponent=' + chosenID + ']');

                const girlShardsReward = $(".slot.girl_ico[data-rewards]", opponentBlock);
                if (girlShardsReward.length > 0) { logHHAuto("Girl shard reward found for chosen opponent"); }
                let hasWantedGirlReward = girlShardsReward.length > 0;
                if (hasWantedGirlReward && seasonFocus === "girl") {
                    const dataRewardsList = girlShardsReward.map((_index, slot) => $(slot).attr('data-rewards') || '').get();
                    const pageReward = Season.getOpponentGirlReward(chosenID);
                    if (pageReward === "skinOnly" || pageReward === "none") {
                        logHHAuto("Season focus 'girl': the game lists the reward girl as owned, remaining fight reward is her skin.");
                        hasWantedGirlReward = false;
                    } else if (pageReward === "unknown" && Season.isRewardSkinOnly(dataRewardsList)) {
                        logHHAuto("Season focus 'girl': girl already won, remaining fight reward is her skin.");
                        hasWantedGirlReward = false;
                    }
                }
                if (focusOnGirls && !hasWantedGirlReward) {
                    if (maxTierHard || !isMaxTierSet || maxTierReached) {
                        logHHAuto("Ignoring season fights as no girl to win on fight reward");
                        setTimer('nextSeasonTime', randomInterval(30 * 60, 35 * 60));
                        return false;
                    } else {
                        logHHAuto("Below max tier (MT hard off), fighting regardless of event girls.");
                    }
                }

                if (runThreshold > 0) {
                    setStoredValue(HHStoredVarPrefixKey+TK.SeasonHumanLikeRun, "true");
                }
                const toGoTo: string = $(".opponent_perform_button_container :first-child", opponentBlock).first().attr('href') || ''
                if(toGoTo==='') {
                    logHHAuto('Season : Error getting opponent location');
                    setTimer('nextSeasonTime',randomInterval(30*60, 35*60));
                    return false;
                }
                // C1: safeNavigateHref ensures any in-flight game AJAX
                // (e.g. a parallel autoLoop tick) gets to finish before
                // the URL change cancels open XHRs (issue #1598).
                safeNavigateHref(addNutakuSession(toGoTo) as string);
                logHHAuto(`Going to crush : ${$(".personal_info div.player-name", opponentBlock).text()} (${chosenID})`);
                setTimer('nextSeasonTime',5);
                return true;
            }
        }
        else
        {
            const current_kisses = Season.getEnergy();
            // Switch to the correct screen
            logHHAuto("Remaining kisses : "+ current_kisses);
            if ( current_kisses > 0 )
            {
                logHHAuto("Switching to Season Arena screen.");
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDSeasonArena"));
            }
            else
            {
                let next_refresh = getHHVars('Hero.energies.kiss.next_refresh_ts')
                if (next_refresh === 0) {
                    next_refresh = 15*60;
                }
                setTimer('nextSeasonTime', randomInterval(next_refresh+10, next_refresh + 180));
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            }
            return;
        }
    }

    /**
     * The unclaimed-rewards recap on the season page (#1801). It used to sit
     * anchored at its bottom edge and grew upwards with every row of reward
     * types: measured at 1440 px, two rows end below "Find Opponents", a
     * third covers the button. It now hangs from the button's lower edge,
     * folded to its title, and opens downwards while the mouse is over it.
     */
    static displayRewardsDiv() {
        try{
            const target = $('.seasons_controls_holder_global');
            const hhRewardId = 'HHSeasonRewards';
            if ($('#' + hhRewardId).length <= 0) {
                const rewardCountByType = Season.getNotClaimedRewards();
                showRewardsRecap(target, hhRewardId, rewardCountByType, getTextForUI('rewardsToCollectTitle', "elementText"));
                const types = $('#' + hhRewardId + ' .slot').length;
                if (types > 0) $('#' + hhRewardId + ' h1').append(` (${types})`);
            }
            Season.placeRewardsDiv(document.getElementById(hhRewardId));
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            const errName = err instanceof Error ? err.name : 'Error';
            logHHAuto(`ERROR in display Season rewards: ${errName}, ${message}`);
        }
    }

    /**
     * Below "Find Opponents", left-aligned with it. From the button's layout
     * box on every call, as SeasonTarget.addButton places its button, so a
     * re-render of the page takes the recap along.
     */
    static placeRewardsDiv(box: HTMLElement | null) {
        const findOpponents = $('.seasons_controls_holder a[href*="season-arena"] .blue_button_L').get(0) as HTMLElement | undefined;
        const container = box?.offsetParent;
        if (!box || !findOpponents || !container) return;
        let top = findOpponents.offsetHeight;
        let left = 0;
        let el: Element | null = findOpponents;
        while (el instanceof HTMLElement && el !== container) {
            top += el.offsetTop;
            left += el.offsetLeft;
            el = el.offsetParent;
        }
        if (el !== container) return;
        box.style.top = (top + 6) + 'px';
        box.style.left = left + 'px';
    }

    static getNotClaimedRewards() {
        const arrayz = $('.rewards_pair');
        const halves = PassHelper.TRACK_HALVES.season;
        return countOpenRewards(arrayz, halves.free, PassHelper.ownsPass('season') ? halves.paid : "");
    }

    static goAndCollect()
    {
        const rewardsToCollect = getStoredArray<string>(HHStoredVarPrefixKey+SK.autoSeasonCollectablesList);

        if (getPage() === ConfigHelper.getHHScriptVars("pagesIDSeason"))
        {
            Season.getRemainingTime();
            const seasonEnd = getSecondsLeft("SeasonRemainingTime");
            logHHAuto("Season end in " + debugDate(seasonEnd));

            // With a known remaining time inside the final window the sweep runs
            // on every visit; the collect-all timer only schedules the script's own
            // visit. The collect round used to arrive seconds before that timer ran
            // out and push it back 6 h. An unknown or expired end (0) keeps the
            // timer, as before.
            if ((seasonEnd > 0 || checkTimer('nextSeasonCollectAllTime')) && seasonEnd < getLimitTimeBeforeEnd() && getStoredValue(HHStoredVarPrefixKey+SK.autoSeasonCollectAll) === "true")
            {
                if($(ConfigHelper.getHHScriptVars("selectorClaimAllRewards")).length > 0)
                {
                    logHHAuto("Going to collect all Season item at once.");
                    setTimeout(function (){
                        $(ConfigHelper.getHHScriptVars("selectorClaimAllRewards"))[0].click();
                        setTimer('nextSeasonCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), seasonEnd)); // Add timer to check again later if there is new items to collect
                        setTimeout(function (){gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));},500);
                    },500);
                    return true;
                }
                else
                {
                    setTimer('nextSeasonCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), seasonEnd));
                }
            }
            if (checkTimer('nextSeasonCollectTime') && getStoredValue(HHStoredVarPrefixKey+SK.autoSeasonCollect) === "true")
            {
                logHHAuto("Going to collect Season.");
                logHHAuto("setting autoloop to false");
                setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");

                // Each reward claims on its own here. Without the pass the
                // pass rewards read claimable too (measured), so only the free
                // ones are taken.
                const limitClassPass = PassHelper.ownsPass('season') ? "" : ".free_reward";

                const buttonsToCollect:{reward: string; button: HTMLElement; tier: string; paid: boolean}[] = [];
                const listSeasonTiersToClaim = $("#seasons_tab_container .rewards_pair .reward_wrapper.reward_is_claimable"+limitClassPass);
                logHHAuto('Found ' + listSeasonTiersToClaim.length + ' rewards available for collection before filtering');
                for (let currentReward = 0 ; currentReward < listSeasonTiersToClaim.length ; currentReward++)
                {
                    const currentRewardSlot = readRewardType($(".slot, .shards_girl_ico",listSeasonTiersToClaim[currentReward])[0]);
                    const currentTier = $(".tier_number",$(listSeasonTiersToClaim[currentReward]).parent())[0].innerText;
                    if (rewardsToCollect.includes(currentRewardSlot))
                    {
                        if (listSeasonTiersToClaim[currentReward].className.indexOf('pass-reward') > 0)
                        {
                            logHHAuto("Adding for collection tier n°"+currentTier+" reward (paid) : "+currentRewardSlot);
                            buttonsToCollect.push({reward : currentRewardSlot, button : listSeasonTiersToClaim[currentReward], tier : currentTier, paid:true});
                        }
                        else
                        {
                            logHHAuto("Adding for collection n°"+currentTier+" reward (free) : "+currentRewardSlot);
                            buttonsToCollect.push({reward : currentRewardSlot, button : listSeasonTiersToClaim[currentReward], tier : currentTier, paid:false});
                        }
                    }
                }

                if (buttonsToCollect.length >0)
                {
                    function collectSeasonRewards(inHasSelected = false)
                    {
                        if (buttonsToCollect.length >0)
                        {
                            const currentToCollect = buttonsToCollect[0];
                            if (inHasSelected)
                            {
                                const rewardPlaceHolder = $("#preview_placeholder .reward_wrapper.reward_is_claimable, #preview_placeholder .reward_wrapper.reward_is_next");
                                const currentSelectedRewardType = readRewardType($(".slot, .shards_girl_ico",rewardPlaceHolder)[0]);
                                const currentTier = $("#preview_tier")[0].innerText.split(" ")[1];
                                if (
                                    rewardPlaceHolder.length >0
                                    && rewardsToCollect.includes(currentSelectedRewardType)
                                    && currentSelectedRewardType === currentToCollect.reward
                                    && currentTier === currentToCollect.tier
                                )
                                {
                                    logHHAuto("Collecting tier n°"+currentToCollect.tier+" : "+currentSelectedRewardType);
                                    setTimeout(function (){$("#claim_btn_s")[0].click();},500);
                                }
                                else
                                {
                                    logHHAuto(`Issue collecting n°${currentToCollect.tier} : ${currentToCollect.reward} : \n`
                                            +`rewardPlaceHolder.length : ${rewardPlaceHolder.length}\n`
                                            +`rewardsToCollect.includes(currentSelectedRewardType) : ${rewardsToCollect.includes(currentSelectedRewardType)}\n`
                                            +`currentSelectedRewardType : ${currentSelectedRewardType} / currentToCollect.reward : ${currentToCollect.reward} => ${currentSelectedRewardType === currentToCollect.reward}\n`
                                            +`currentTier : ${currentTier} / currentToCollect.tier : ${currentToCollect.tier} => ${currentTier === currentToCollect.tier}`);

                                    logHHAuto("Proceeding with next one.");
                                }

                                buttonsToCollect.shift();
                                setTimeout(collectSeasonRewards,1000);
                                return;
                            }
                            else
                            {
                                logHHAuto("Selecting reward n°"+currentToCollect.tier+" : "+currentToCollect.reward);
                                currentToCollect.button.click();
                                setTimeout(function () {collectSeasonRewards(true);}, randomInterval(300, 500));
                            }
                        }
                        else
                        {
                            logHHAuto("Season collection finished.");
                            setTimer('nextSeasonCollectTime',ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180));
                            gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                        }
                    }
                    collectSeasonRewards();
                    return true;
                }
                else
                {
                    logHHAuto("No season collection to do.");
                    setTimer('nextSeasonCollectTime',ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180));
                    setTimer('nextSeasonCollectAllTime', collectAllDelay(ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60,180), seasonEnd));
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                    return false;
                }
            }
            return false;
        }
        else
        {
            logHHAuto("Switching to Season Rewards screen.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDSeason"));
            return true;
        }
    }
    static styles() {
        if (getStoredValue(HHStoredVarPrefixKey +SK.AllMaskRewards) === "true")
        {
            Season.maskReward();
        }
    }

    static stylesBattle() {
        GM_addStyle('#season-arena .opponents_arena .opponent_perform_button_container {'
            + 'width: 200px;}'
        );

        GM_addStyle('.green_button_L.btn_season_perform, .leagues_team_block .challenge button.blue_button_L {'
            + 'background-image: linear-gradient(to top,#008ed5 0,#05719c 100%);'
            + '-webkit-box-shadow: 0 3px 0 rgb(13 22 25 / 35%), inset 0 3px 0 #6df0ff;'
            + '-moz-box-shadow: 0 3px 0 rgba(13,22,25,.35),inset 0 3px 0 #6df0ff;'
            + 'box-shadow: 0 3px 0 rgb(13 22 25 / 35%), inset 0 3px 0 #6df0ff;}'
        );

        GM_addStyle('#season-arena .matchRatingNew {'
            + 'display: flex;'
            + 'align-items: center;'
            + 'justify-content: space-between;}'
        );

        GM_addStyle('#powerLevelScouterChosen, #powerLevelScouterNonChosen {'
            + 'width: 25px;}'
        );

        GM_addStyle('.matchRatingNew {'
            + 'text-align: center; '
            + 'text-shadow: 1px 1px 0 #000, -1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000; '
            + 'line-height: 17px; '
            + 'font-size: 14px;}'
        );

        GM_addStyle('.plus {'
            + 'color: #66CD00;}'
        );

        GM_addStyle('.minus {'
            + 'color: #FF2F2F;}'
        );

        GM_addStyle('.close {'
            + 'color: #FFA500;}'
        );

        GM_addStyle('#powerLevelScouter {'
            + 'width: 25px;}'
        );
        GM_addStyle('#powerLevelScouterChosen {'
            + 'width: 25px;}'
        );
    }
    static maskReward()
    {
        if($('.HHaHidden').length > 0 || $('.script-hide-claimed').length > 0  /*OCD*/) {
            return;
        }
        var arrayz;
        var nbReward;
        let modified=false;
        arrayz = $('.rewards_pair:not([style*="display:none"]):not([style*="display: none"])');
        nbReward = PassHelper.ownsPass('season') ? 2 : 1;

        var obj;
        if (arrayz.length > 0) {
            for (var i2 = arrayz.length - 1; i2 >= 0; i2--) {
                obj = $(arrayz[i2]).find('.tick_s:not([style*="display:none"]):not([style*="display: none"])');
                if (obj.length >= nbReward) {
                    arrayz[i2].style.display = "none";
                    $(arrayz[i2]).addClass('HHaHidden');
                    modified = true;
                }
            }
        }
        if (modified)
        {
            $('.rewards_seasons_row').css('width', 'max-content');
        }
    }
}