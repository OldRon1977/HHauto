// Season.ts -- the fight of the Season (Kiss) game mode: opponent selection,
// energy tracking and fight automation.
//
// The Season (also known as Kiss) mode is a PvP competition with its own
// energy system and ranking. This module selects opponents based on win
// probability (using BDSM calculations), manages season-specific energy
// and handles fight automation within the seasonal ladder. Collecting and
// showing its tier rewards is features/season.
//
// Depends on: mechanics/seasonArena.ts (the opponents), Season.pure.ts (parsing)
// Used by: Service/AutoLoop.ts, Service/AutoLoopPageHandlers.ts, Service/InfoService.ts and others
//
import { ConfigHelper } from "../../game/ConfigHelper";
import { getHHVars } from "../../game/gameVars";
import { readArenaOpponents } from "../../game/pageData";
import { findOpponentCard, readFightAddress, readOpponentName } from "../../game/seasonArenaPage";
import { getTextForUI } from "../../Helper/LanguageHelper";
import { getPage } from "../../game/PageHelper";
import { getStoredValue, setStoredValue } from "../../core/storage/storage";
import { getTimeLeft } from "../../mechanics/timeLeft";
import { randomInterval } from "../../core/random";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { pInfoRow } from "../../core/pInfoRow";
import { addNutakuSession, gotoPage, safeNavigateHref } from "../../game/PageNavigationService";
import { isAnyNormalBoosterActive } from "../../mechanics/equippedBoosters";
import { readSeasonRaids } from "../../mechanics/loveRaids";
import { readPlannedSpending } from "../../mechanics/paranoiaSpendings";
import { addArenaStyle, chooseArenaOpponent, payForNewOpponents } from "../../mechanics/seasonArena";
import type { ArenaOpponent } from "../../mechanics/seasonArena";
import { logHHAuto } from "../../core/log/log";
import { safeJsonParse } from "../../core/json";
import { HHStoredVarPrefixKey } from "../../config/HHStoredVars";
import { SK, TK } from "../../config/StorageKeys";
import { isBlockedOnlyByMissingBooster, seasonGirlReward, SeasonGirlReward } from "./Season.pure";

export class Season {
    static LAST_SEASON_LEVEL = 63;
    static MIN_MOJO_FIGHT = 8;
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
     * reds are to be paid away.
     */
    static async moduleSimSeasonBattle(autoRun=false)
    {
        if (!autoRun && getStoredValue(HHStoredVarPrefixKey + SK.seasonDisplayPowerCalc) !== "true") {
            if (getStoredValue(HHStoredVarPrefixKey + TK.Debug) === 'true') logHHAuto("Auto season : Display power calc is disabled, not simulating fight.");
            return -1;
        }
        const choice = await chooseArenaOpponent(opponents =>
            Season.getBestOppo(opponents, Season.getEnergy(), Season.getEnergyMax()).chosenIndex);
        if (choice.kind === "fight") return choice.opponentId;
        return choice.kind === "payForNew" ? -2 : -1;
    }

    static getBestOppo(seasonOpponents: ArenaOpponent[], current_kisses=1, max_kisses=10) {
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
        const seasonRaids = readSeasonRaids();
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
                payForNewOpponents();
                logHHAuto("setting autoloop to false");
                setTimer('nextSeasonTime',5);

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
                const opponentBlock = findOpponentCard(chosenID);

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
                const toGoTo = readFightAddress(opponentBlock);
                if(toGoTo==='') {
                    logHHAuto('Season : Error getting opponent location');
                    setTimer('nextSeasonTime',randomInterval(30*60, 35*60));
                    return false;
                }
                // C1: safeNavigateHref ensures any in-flight game AJAX
                // (e.g. a parallel autoLoop tick) gets to finish before
                // the URL change cancels open XHRs (issue #1598).
                safeNavigateHref(addNutakuSession(toGoTo) as string);
                logHHAuto(`Going to crush : ${readOpponentName(opponentBlock)} (${chosenID})`);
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

    static stylesBattle() {
        addArenaStyle();
    }
}