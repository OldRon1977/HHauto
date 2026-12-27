// AutoLoopPageHandlers.ts
//
// The page handlers: what runs for the current page on every loop
// iteration, after the pipeline blocks and outside the master switch.
//
// Most of it enriches the page -- reward recaps, opponent info, timers,
// power calc, the gear and sell tools -- and parses what the page shows.
// Some of it acts: the event pages resume a collect sweep a reload
// interrupted (features/pathOfAttraction, features/livelyScene),
// the harem tools (features/haremList, features/girlPage) and the queued mythic upgrade
// run on their own pages. Unlike the pipeline blocks, nothing here is
// picked one at a time; the page ID alone decides.
//
// Used by: AutoLoop.autoLoop() (called after action handlers)

import { AutoLoopContext } from '../core/scheduler/AutoLoopContext';
import { ConfigHelper } from "../game/ConfigHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getStoredValue } from "../core/storage/storage";
import { pentaDrill } from "../features/pentaDrill/feature";
import { labyrinth } from "../features/labyrinth/feature";
import { Spreadsheet } from '../Module/Spreadsheet';
import { team } from "../features/team/feature";
import { captureOpponentSnapshot } from "../mechanics/leagueOpponents";
import { isBoosterStatusNeeded } from "../app/boosterStatus";
import { gear } from "../features/gear/feature";
import { market } from "../features/market/feature";
import { limitToOneReading, readBoostersFromMarket } from "../mechanics/equippedBoosters";
import { champion } from "../features/champion/feature";
import { club } from "../features/club/feature";
import { clubChampion } from "../features/clubChampion/feature";
import { showTeamTools } from "../mechanics/championTeam";
import { contest } from "../features/contest/feature";
import { dailyGoals } from "../features/dailyGoals/feature";
import { doublePenetration } from "../features/doublePenetration/feature";
import { eventMarks } from "../features/eventMarks/feature";
import { isDoublePenetrationAddress } from "../game/doublePenetrationPage";
import { isFeatureUnlocked } from "../mechanics/featureGate";
import { logHHAuto } from "../core/log/log";
import { readDisplayedEventId } from "../game/eventPage";
import { findEventKind, isEventReadable } from "../mechanics/eventKinds";
import { visitEvent } from "../mechanics/eventVisit";
import { league } from "../features/league/feature";
import { livelyScene } from "../features/livelyScene/feature";
import { loveRaids } from "../features/loveRaids/feature";
import { pathOfAttraction } from "../features/pathOfAttraction/feature";
import { isPathOfAttractionAddress } from "../game/pathOfAttractionPage";
import { pathOfGlory } from "../features/pathOfGlory/feature";
import { pathOfValor } from "../features/pathOfValor/feature";
import { seasonTarget } from "../features/seasonTarget/feature";
import type { ScriptPopup } from "../core/feature/ScriptPopup";
import { fillHHPopUp, isDisplayedHHPopUp, maskHHPopUp } from "../Utils/HHPopup";
import { seasonal } from "../features/seasonal/feature";
import { season } from "../features/season/feature";
import { girlPage } from "../features/girlPage/feature";
import { haremList } from "../features/haremList/feature";
import { readSecondsToLeagueEnd } from "../game/leaguePage";
import { pachinko } from "../features/pachinko/feature";
import { placeOfPower } from "../features/placeOfPower/feature";
import { showTeamSelectionButton } from "../app/teamSelection";
import { TeamSelectionPopup } from "../Module/TeamSelectionPopup";
import { updateHaremSize } from "../mechanics/haremSize";
import { endHaremToolRun, toolAction, toolMode } from "../mechanics/haremToolRun";
import { hideClaimedTiers, showPotionsPathRecap } from "../mechanics/potionsPath";
import { callItOnce } from "../Utils/Utils";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK } from "../config/StorageKeys";
import { AdsService } from "./AdsService";
import { workPauseControl } from "./WorkPause";

// The league opponent snapshot is written once per page load; a reload starts this file anew.
let opponentSnapshotTaken = false;
// Same lifetime: the Double Penetration tab is drawn once per page load.
let doublePenetrationShown = false;
// Same lifetime: the Lively Scene tab is drawn and its sweep resumed once per page load.
let livelySceneShown = false;
// Same lifetime: the Path of Attraction sweep is resumed once per page load.
let pathOfAttractionShown = false;
// Same lifetime: the completed events are marked on the home page once per page load.
let completedEventsMarked = false;
// Same lifetime: the claimed season tiers are hidden once per page load.
let seasonClaimedHidden = false;
// Same lifetime: the home page ends a run of the harem tools once per page load.
let haremToolRunEnded = false;
// Same lifetime: a team run of the harem tools is continued once per page load.
const continueTeamRunOnce = callItOnce(() => haremList.continueTeamRun(
    (labelId) => getTextForUI(labelId, "elementText")));

// Same lifetime: a run of the harem tools takes one step per load of a girl's page.
const continueRunOnce = callItOnce(() => girlPage.continueRun(
    (labelId) => getTextForUI(labelId, "elementText"),
    workPauseControl));

// Same lifetime: the grade of a girl is paid for once per page load.
const payGradeQuestOnce = callItOnce(girlPage.payGradeQuest);

const scriptPopup: ScriptPopup = {
    open: fillHHPopUp,
    close: maskHHPopUp,
    isOpen: () => Boolean(isDisplayedHHPopUp()),
};

// Same lifetime: the menu of a girl is added once per page load.
const showGirlMenuOnce = callItOnce(() => girlPage.showMenu(
    (labelId) => getTextForUI(labelId, "elementText"),
    (labelId) => getTextForUI(labelId, "tooltip"),
    scriptPopup));

// Same lifetime: the scroll hint of the team list follows the clicks by itself.
const showScrollHintOnce = callItOnce(() => team.showScrollHint(
    (labelId) => getTextForUI(labelId, "elementText")));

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
    seasonTarget.onPage((labelId) => getTextForUI(labelId, "elementText"));
    // The upgrade pages are matched on their path: the mythic one carries no
    // `page` attribute, so it never reaches the switch below. The run is a
    // no-op unless "Upgrade Gear" or "Level-up gear" filled a queue, so this
    // cannot fire on its own.
    if (gear.isUpgradePageOpen()) {
        // Marks first: this is the page where material is picked by hand, so
        // the stars have to be there whether or not a queued run follows.
        gear.showKeepMarks();
        await gear.workOnUpgradePage(workPauseControl);
        return;
    }

    switch (ctx.currentPage)
    {
        case ConfigHelper.getHHScriptVars("pagesIDLeaderboard"):
            // Once per page load, and only once the list is there: the team
            // selection against the open opponents reads this snapshot on the
            // edit-team page, where opponents_list does not exist.
            if (!opponentSnapshotTaken) {
                opponentSnapshotTaken = captureOpponentSnapshot(readSecondsToLeagueEnd());
            }
            if (getStoredValue(HHStoredVarPrefixKey+SK.showCalculatePower) === "true")
            {
                league.onPage(
                    (labelId) => getTextForUI(labelId, "elementText"),
                    (labelId) => getTextForUI(labelId, "tooltip"),
                );
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDSeasonArena"):
            // Not right after a fight of the script.
            if (getStoredValue(HHStoredVarPrefixKey+SK.showCalculatePower) === "true" && ctx.lastActionPerformed !== "season")
            {
                season.showChosenOpponent();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDSeason"):
            seasonTarget.showStartButton(
                (labelId) => getTextForUI(labelId, "elementText"),
                (labelId) => getTextForUI(labelId, "tooltip"),
                scriptPopup);
            if (!seasonClaimedHidden)
            {
                seasonClaimedHidden = true;
                if (getStoredValue(HHStoredVarPrefixKey+SK.AllMaskRewards) === "true")
                {
                    season.hideClaimedRewards();
                }
            }
            season.onPage();
            if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
            {
                season.showOpenRewards((labelId) => getTextForUI(labelId, "elementText"));
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPentaDrillArena"):
            if (getStoredValue(HHStoredVarPrefixKey + SK.showCalculatePower) === "true")
            {
                pentaDrill.showChosenOpponent();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPentaDrill"):
            pentaDrill.onPage();
            if (getStoredValue(HHStoredVarPrefixKey+SK.showRewardsRecap) === "true")
            {
                pentaDrill.showOpenRewards((labelId) => getTextForUI(labelId, "elementText"));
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
            placeOfPower.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDDailyGoals"):
        case ConfigHelper.getHHScriptVars("pagesIDMissions"):
            setTimeout(dailyGoals.onPage, 500);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDShop"):
            if (getStoredValue(HHStoredVarPrefixKey+SK.showMarketTools) === "true")
            {
                market.showSellTools(
                    (labelId) => getTextForUI(labelId, "elementText"),
                    (labelId) => getTextForUI(labelId, "tooltip"));
                // Same gate as the sell tools: both live on the armor tab of
                // the market and are manual, player-triggered actions.
                gear.showGearMenu(
                    (labelId) => getTextForUI(labelId, "elementText"),
                    (labelId) => getTextForUI(labelId, "tooltip"),
                    scriptPopup,
                    workPauseControl);
            }
            if(isBoosterStatusNeeded()) {
                limitToOneReading();
                setTimeout(readBoostersFromMarket, 200);
            }
            market.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDHome"):
            setTimeout(season.addMarks,500);
            setTimeout(pathOfValor.addMarks,500);
            setTimeout(pathOfGlory.addMarks,500);
            if (!completedEventsMarked)
            {
                completedEventsMarked = true;
                setTimeout(() => eventMarks.addMarks((labelId) => getTextForUI(labelId, "tooltip")), 500);
            }
            Spreadsheet.run = callItOnce(Spreadsheet.run);
            Spreadsheet.run();
            team.onHomePage();
            dailyGoals.addMarks();

            // A run of the harem tools the player walked away from must not go
            // on with the next girl page.
            if (!haremToolRunEnded)
            {
                haremToolRunEnded = true;
                endHaremToolRun();
            }

            AdsService.closeHomeAds();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDHarem"):
            haremList.showTools(
                (labelId) => getTextForUI(labelId, "elementText"),
                (labelId) => getTextForUI(labelId, "tooltip"),
                scriptPopup);
            ctx.busy = await continueTeamRunOnce();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDGirlPage"):
            // Where the game lands after a girl item reached level 10; a
            // no-op unless Level-up gear left a queue.
            gear.continueGirlUpgrade(workPauseControl);
            showGirlMenuOnce();
            girlPage.showSkillButtons(
                (labelId) => getTextForUI(labelId, "elementText"),
                (labelId) => getTextForUI(labelId, "tooltip"));
            ctx.busy = await continueRunOnce();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPachinko"):
            pachinko.showStartButton(
                (labelId) => getTextForUI(labelId, "elementText"),
                (labelId) => getTextForUI(labelId, "tooltip"),
                scriptPopup);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDEditTeam"):
            showTeamSelectionButton({
                getText: (labelId) => getTextForUI(labelId, "elementText"),
                getTooltip: (labelId) => getTextForUI(labelId, "tooltip"),
                popup: scriptPopup,
                workPause: workPauseControl,
            }, (actions) => { TeamSelectionPopup.open(actions); });
            haremList.showExportButton(
                (labelId) => getTextForUI(labelId, "elementText"),
                (labelId) => getTextForUI(labelId, "tooltip"));
            updateHaremSize();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDBattleTeams"):
            showScrollHintOnce();
            gear.onPage();
            haremList.showExportButton(
                (labelId) => getTextForUI(labelId, "elementText"),
                (labelId) => getTextForUI(labelId, "tooltip"));
            updateHaremSize();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDWaifu"):
            haremList.showExportButton(
                (labelId) => getTextForUI(labelId, "elementText"),
                (labelId) => getTextForUI(labelId, "tooltip"));
            updateHaremSize();
            ctx.busy = await continueTeamRunOnce();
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
            setTimeout(() => { champion.onPage(); }, 500);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDChampionsPage"):
            showTeamTools((labelId) => getTextForUI(labelId, "elementText"), (labelId) => getTextForUI(labelId, "tooltip"));
            break;
        case ConfigHelper.getHHScriptVars("pagesIDClubChampion"):
            showTeamTools((labelId) => getTextForUI(labelId, "elementText"), (labelId) => getTextForUI(labelId, "tooltip"));
            clubChampion.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDQuest"):
            const haremItem = toolAction.read();
            const haremGirlMode = toolMode.read();
            if(haremGirlMode && (haremItem === "affection" || haremItem === "levelup")) {
                ctx.busy = payGradeQuestOnce();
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
                labyrinth.onPage();
            }
            break;
        case ConfigHelper.getHHScriptVars("pagesIDEditLabyrinthTeam"):
            labyrinth.showTeamEditorTools(
                (labelId) => getTextForUI(labelId, "elementText"),
                (labelId) => getTextForUI(labelId, "tooltip"));
            break;
    }
}
