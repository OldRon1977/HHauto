// AutoLoopPageHandlers.ts
//
// The page handlers: what runs for the current page on every loop
// iteration, after the pipeline blocks and outside the master switch.
//
// Most of it enriches the page -- reward recaps, opponent info, timers,
// power calc, the gear and sell tools -- and parses what the page shows.
// Some of it acts: the event pages resume a collect sweep a reload
// interrupted (features/pathOfAttraction, features/livelyScene),
// the harem tools (Harem.run, HaremGirl.run) and the queued mythic upgrade
// run on their own pages. Unlike the pipeline blocks, nothing here is
// picked one at a time; the page ID alone decides.
//
// Used by: AutoLoop.autoLoop() (called after action handlers)

import { AutoLoopContext } from '../core/scheduler/AutoLoopContext';
import { ConfigHelper } from "../game/ConfigHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getStoredValue } from "../core/storage/storage";
import { PentaDrill } from '../Module/PentaDrill';
import { Spreadsheet } from '../Module/Spreadsheet';
import { BlessingService } from './BlessingService';
import { LeagueOpponentSnapshot } from './LeagueOpponentSnapshot';
import { Booster } from "../Module/Booster";
import { Champion } from "../Module/Champion";
import { club } from "../features/club/feature";
import { ClubChampion } from "../Module/ClubChampion";
import { showTeamTools } from "../mechanics/championTeam";
import { contest } from "../features/contest/feature";
import { dailyGoals } from "../features/dailyGoals/feature";
import { EquipmentGear } from "../Module/EquipmentGear";
import { doublePenetration } from "../features/doublePenetration/feature";
import { eventMarks } from "../features/eventMarks/feature";
import { isDoublePenetrationAddress } from "../game/doublePenetrationPage";
import { isFeatureUnlocked } from "../mechanics/featureGate";
import { logHHAuto } from "../core/log/log";
import { readDisplayedEventId } from "../game/eventPage";
import { findEventKind, isEventReadable } from "../mechanics/eventKinds";
import { visitEvent } from "../mechanics/eventVisit";
import { livelyScene } from "../features/livelyScene/feature";
import { loveRaids } from "../features/loveRaids/feature";
import { pathOfAttraction } from "../features/pathOfAttraction/feature";
import { isPathOfAttractionAddress } from "../game/pathOfAttractionPage";
import { pathOfGlory } from "../features/pathOfGlory/feature";
import { pathOfValor } from "../features/pathOfValor/feature";
import { Season } from "../Module/Events/Season";
import { SeasonTarget } from "../Module/Events/SeasonTarget";
import { seasonal } from "../features/seasonal/feature";
import { Harem } from "../Module/harem/Harem";
import { HaremGirl } from "../Module/harem/HaremGirl";
import { Labyrinth } from "../Module/Labyrinth";
import { LeagueHelper } from "../Module/League";
import { Pachinko } from "../Module/Pachinko";
import { PlaceOfPower } from "../Module/PlaceOfPower";
import { Shop } from "../Module/Shop";
import { TeamModule } from "../Module/TeamModule";
import { updateHaremSize } from "../mechanics/haremSize";
import { hideClaimedTiers, showPotionsPathRecap } from "../mechanics/potionsPath";
import { callItOnce } from "../Utils/Utils";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { AdsService } from "./AdsService";

// Tracks whether the read-only Season-arena power-calc preview has already
// been rendered on the current page load. Reset implicitly on every page
// navigation (full reload re-initialises the module). Used instead of
// wrapping Season.moduleSimSeasonBattle in callItOnce -- see issue #1722.
let seasonArenaPreviewShown = false;
// Same lifetime: the league opponent snapshot is written once per page load.
let opponentSnapshotTaken = false;
// Same lifetime: the Double Penetration tab is drawn once per page load.
let doublePenetrationShown = false;
// Same lifetime: the Lively Scene tab is drawn and its sweep resumed once per page load.
let livelySceneShown = false;
// Same lifetime: the Path of Attraction sweep is resumed once per page load.
let pathOfAttractionShown = false;
// Same lifetime: the completed events are marked on the home page once per page load.
let completedEventsMarked = false;

/** Runs on every tick: draws what is missing and hides what has been claimed since. */
function drawPathOfAttractionPage(): void {
    if (getStoredValue(HHStoredVarPrefixKey+SK.AllMaskRewards) === "true")
    {
        setTimeout(pathOfAttraction.hideClaimedRewards, 500);
    }
    if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
    {
        pathOfAttraction.showOpenRewards((labelId) => getTextForUI(labelId, "elementText"));
    }
    pathOfAttraction.showCollectAllButton(
        (labelId) => getTextForUI(labelId, "elementText"),
        (labelId) => getTextForUI(labelId, "tooltip"));
}

async function runPathOfAttractionPage(): Promise<void> {
    if (!isPathOfAttractionAddress()) return;
    logHHAuto("On path of attraction event.");
    // The shortcut to the club champion is a display choice and gates nothing
    // but itself: collecting does not hang on it (#1816).
    if (ConfigHelper.getHHScriptVars("isEnabledClubChamp", false)
        && getStoredValue(HHStoredVarPrefixKey+SK.showClubButtonInPoa) === "true")
    {
        pathOfAttraction.showClubChampionButtons((labelId) => getTextForUI(labelId, "elementText"));
    }
    await pathOfAttraction.resumeCollecting();
}

async function runLivelyScenePage(): Promise<void> {
    livelyScene.showCollectAllButton(
        (labelId) => getTextForUI(labelId, "elementText"),
        (labelId) => getTextForUI(labelId, "tooltip"));
    if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
    {
        livelyScene.showOpenRewards();
    }
    await livelyScene.resumeCollecting();
}

function showDoublePenetrationPage(): void {
    if (!isDoublePenetrationAddress()) return;
    logHHAuto("On Double penetration event.");
    if (getStoredValue(HHStoredVarPrefixKey+SK.showClubButtonInPoa) === "true" && ConfigHelper.getHHScriptVars("isEnabledClubChamp", false))
    {
        doublePenetration.showClubChampionButtons((labelId) => getTextForUI(labelId, "elementText"));
    }
    if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
    {
        doublePenetration.showOpenRewards(
            (labelId) => getTextForUI(labelId, "elementText"),
            (labelId) => getTextForUI(labelId, "tooltip"));
    }
}

export async function handlePageSpecific(ctx: AutoLoopContext): Promise<void> {
    // The result of a season target that ended follows the player to every page.
    SeasonTarget.showResult();
    // The upgrade pages are matched on their path: the mythic one carries no
    // `page` attribute, so it never reaches the switch below. The run is a
    // no-op unless "Upgrade Gear" or "Level-up gear" filled a queue, so this
    // cannot fire on its own.
    if (EquipmentGear.isUpgradePage()) {
        // Marks first: this is the page where material is picked by hand, so
        // the stars have to be there whether or not a queued run follows.
        EquipmentGear.markKeepersOnUpgradePage();
        await EquipmentGear.runUpgradePage();
        return;
    }

    switch (ctx.currentPage)
    {
        case ConfigHelper.getHHScriptVars("pagesIDLeaderboard"):
            // Once per page load, and only once the list is there: the team
            // selection against the open opponents reads this snapshot on the
            // edit-team page, where opponents_list does not exist.
            if (!opponentSnapshotTaken) {
                opponentSnapshotTaken = LeagueOpponentSnapshot.capture(LeagueHelper.getLeagueEndTime());
            }
            if (getStoredValue(HHStoredVarPrefixKey+SK.showCalculatePower) === "true")
            {
                LeagueHelper.moduleSimLeague = callItOnce(LeagueHelper.moduleSimLeague);
                LeagueHelper.moduleSimLeague();
                LeagueHelper.styles = callItOnce(LeagueHelper.styles);
                LeagueHelper.styles();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDSeasonArena"):
            if (getStoredValue(HHStoredVarPrefixKey+SK.showCalculatePower) === "true" && $("div.matchRatingNew img#powerLevelScouter").length < 3)
            {
                // Display-only power-calc preview. Do NOT wrap Season.stylesBattle or
                // Season.moduleSimSeasonBattle in callItOnce: Season.run() calls the very
                // same static methods, and a consumed once-wrapper makes run() receive
                // undefined from moduleSimSeasonBattle, which then arms a ~30 min timer and
                // stalls Season after a few fights (issue #1722). A module-scoped flag keeps
                // this preview to once per page load without poisoning the shared methods.
                if (ctx.lastActionPerformed !== "season" && !seasonArenaPreviewShown) {
                    seasonArenaPreviewShown = true;
                    Season.stylesBattle();
                    Season.moduleSimSeasonBattle();
                }
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDSeason"):
            SeasonTarget.addButton();
            Season.styles = callItOnce(Season.styles);
            Season.styles();
            Season.getRemainingTime = callItOnce(Season.getRemainingTime);
            Season.getRemainingTime();
            if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
            {
                Season.displayRewardsDiv();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPentaDrillArena"):
            if (getStoredValue(HHStoredVarPrefixKey + SK.showCalculatePower) === "true" && $("img#powerLevelScouterChosen").length === 0)
            {
                PentaDrill.stylesBattle = callItOnce(PentaDrill.stylesBattle);
                PentaDrill.stylesBattle();
                PentaDrill.moduleSimPentaDrillBattle();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPentaDrill"):
            PentaDrill.styles = callItOnce(PentaDrill.styles);
            PentaDrill.styles();
            PentaDrill.getRemainingTime = callItOnce(PentaDrill.getRemainingTime);
            PentaDrill.getRemainingTime();
            if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
            {
                PentaDrill.displayRewardsDiv();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDEvent"):
            const eventID = readDisplayedEventId();
            if (eventID !== '') {
                if (getStoredValue(HHStoredVarPrefixKey+SK.plusEvent) === "true" || getStoredValue(HHStoredVarPrefixKey+SK.plusEventMythic) ==="true")
                {
                    // Reads a tab once per page load and again only when it is
                    // due, so calling it on every tick is safe.
                    visitEvent(eventID);
                    eventMarks.onPage((labelId) => getTextForUI(labelId, "elementText"));
                }

                const kind = findEventKind(eventID);
                if (kind === pathOfAttraction.event && isEventReadable(kind))
                {
                    drawPathOfAttractionPage();
                    if (!pathOfAttractionShown)
                    {
                        pathOfAttractionShown = true;
                        // Not awaited: a failure ends this run and not the tick.
                        runPathOfAttractionPage();
                    }
                }

                // No ten-girl condition: whether the event needs ten girls is
                // not measured (an open question in
                // docs/reference/adventure-quest-flow.md).
                if (kind === doublePenetration.event && isFeatureUnlocked('doublePenetration') && !doublePenetrationShown)
                {
                    doublePenetrationShown = true;
                    showDoublePenetrationPage();
                }

                if (kind === livelyScene.event && ConfigHelper.getHHScriptVars("isEnabledLivelySceneEvent", false) && !livelySceneShown)
                {
                    livelySceneShown = true;
                    // Not awaited: a failure ends this run and not the tick.
                    runLivelyScenePage();
                }
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDBossBang"):
            // The boss-bang fight loop is driven by the handleBossBangFight
            // pipeline block, which holds the scheduler slot on this page so no
            // other block navigates away mid-sequence (issue #1455). No
            // page-specific driver here.
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPoA"):
            if (getStoredValue(HHStoredVarPrefixKey +SK.AllMaskRewards) === "true")
            {
                setTimeout(pathOfAttraction.hideClaimedRewards, 500);
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPowerplacemain"):
            PlaceOfPower.moduleDisplayPopID();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDDailyGoals"):
        case ConfigHelper.getHHScriptVars("pagesIDMissions"):
            setTimeout(dailyGoals.onPage, 500);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDShop"):
            if (getStoredValue(HHStoredVarPrefixKey+SK.showMarketTools) === "true")
            {
                Shop.moduleShopActions();
                // Same gate as the sell tools: both live on the armor tab of
                // the market and are manual, player-triggered actions.
                EquipmentGear.moduleGearActions();
            }
            if(Booster.needBoosterStatusFromStore()) {
                Booster.collectBoostersFromMarket = callItOnce(Booster.collectBoostersFromMarket);
                setTimeout(Booster.collectBoostersFromMarket,200);
            }
            if(!Booster.hasBoosterDataFromMarket()) {
                setTimeout(() => Shop.updateShop(),300);
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDHome"):
            setTimeout(Season.displayRemainingTime,500);
            setTimeout(pathOfValor.addMarks,500);
            setTimeout(pathOfGlory.addMarks,500);
            if (!completedEventsMarked)
            {
                completedEventsMarked = true;
                setTimeout(() => eventMarks.addMarks((labelId) => getTextForUI(labelId, "tooltip")), 500);
            }
            Spreadsheet.run = callItOnce(Spreadsheet.run);
            Spreadsheet.run();
            BlessingService.loadIfExpired();
            dailyGoals.addMarks();

            Harem.clearHaremToolVariables = callItOnce(Harem.clearHaremToolVariables); // Avoid wired loop, if user reach home page, ensure temp var from harem are cleared
            Harem.clearHaremToolVariables();

            AdsService.closeHomeAds();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDHarem"):
            Harem.moduleHarem();
            Harem.run = callItOnce(Harem.run);
            ctx.busy = await Harem.run();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDGirlPage"):
            // Where the game lands after a girl item reached level 10; a
            // no-op unless Level-up gear left a queue.
            EquipmentGear.resumeGirlUpgradeQueue();
            HaremGirl.moduleHaremGirl = callItOnce(HaremGirl.moduleHaremGirl);
            HaremGirl.moduleHaremGirl();
            HaremGirl.showSkillButtons();
            HaremGirl.run = callItOnce(HaremGirl.run);
            ctx.busy = await HaremGirl.run();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPachinko"):
            Pachinko.modulePachinko();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDEditTeam"):
            TeamModule.moduleChangeTeam();
            Harem.moduleHaremExportGirlsData();
            updateHaremSize();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDBattleTeams"):
            TeamModule.moduleTeamList();
            // Read-only: records the fielded team's theme for the gear
            // buttons on the market page, which has no team data.
            EquipmentGear.recordTeamTheme();
            Harem.moduleHaremExportGirlsData();
            updateHaremSize();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDWaifu"):
            Harem.moduleHaremExportGirlsData();
            updateHaremSize();
            Harem.run = callItOnce(Harem.run);
            ctx.busy = await Harem.run();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDContests"):
            setTimeout(dailyGoals.onPage, 500);
            contest.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPoV"):
            if (getStoredValue(HHStoredVarPrefixKey +SK.AllMaskRewards) === "true")
            {
                hideClaimedTiers();
            }
            pathOfValor.onPage();
            if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
            {
                showPotionsPathRecap(getTextForUI('rewardsToCollectTitle', "elementText"));
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPoG"):
            if (getStoredValue(HHStoredVarPrefixKey +SK.AllMaskRewards) === "true")
            {
                hideClaimedTiers();
            }
            pathOfGlory.onPage();
            if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
            {
                showPotionsPathRecap(getTextForUI('rewardsToCollectTitle', "elementText"));
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDSeasonalEvent"):
            if (getStoredValue(HHStoredVarPrefixKey +SK.AllMaskRewards) === "true")
            {
                seasonal.hideClaimedRewards();
            }
            if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
            {
                seasonal.showOpenRewards(
                    (labelId) => getTextForUI(labelId, "elementText"),
                    (labelId) => getTextForUI(labelId, "tooltip"));
            }
            seasonal.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDChampionsMap"):
            if (getStoredValue(HHStoredVarPrefixKey+SK.autoChamps) ==="true") {
                Champion.findNextChamptionTime = callItOnce(Champion.findNextChamptionTime);
                setTimeout(Champion.findNextChamptionTime,500);
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDChampionsPage"):
            showTeamTools((labelId) => getTextForUI(labelId, "elementText"), (labelId) => getTextForUI(labelId, "tooltip"));
            break;
        case ConfigHelper.getHHScriptVars("pagesIDClubChampion"):
            showTeamTools((labelId) => getTextForUI(labelId, "elementText"), (labelId) => getTextForUI(labelId, "tooltip"));
            ClubChampion.resetTimerIfNeeded = callItOnce(ClubChampion.resetTimerIfNeeded);
            ClubChampion.resetTimerIfNeeded();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDQuest"):
            const haremItem = getStoredValue(HHStoredVarPrefixKey+TK.haremGirlActions);
            const haremGirlMode = getStoredValue(HHStoredVarPrefixKey+TK.haremGirlMode);
            if(haremGirlMode && (haremItem === HaremGirl.AFFECTION_TYPE || haremItem === HaremGirl.LEVEL_UP_TYPE)) {
                HaremGirl.payGirlQuest = callItOnce(HaremGirl.payGirlQuest);
                ctx.busy = HaremGirl.payGirlQuest();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDClub"):
            club.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDLoveRaid"):
            loveRaids.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDLabyrinth"):
            if (getStoredValue(HHStoredVarPrefixKey+SK.showCalculatePower) === "true")
            {
                Labyrinth.sim();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDEditLabyrinthTeam"):
            Labyrinth.moduleBuildTeam = callItOnce(Labyrinth.moduleBuildTeam);
            Labyrinth.moduleBuildTeam();
            break;
    }
}
