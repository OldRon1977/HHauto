// pageHandlers.ts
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
// Used by: autoLoop.ts (on every tick, after the blocks)

import { callItOnce } from "../core/callItOnce";
import type { ScriptPopup } from "../core/feature/ScriptPopup";
import { logHHAuto } from "../core/log/log";
import type { AutoLoopContext } from "../core/scheduler/AutoLoopContext";
import { ads } from "../features/ads/feature";
import { blessingSheet } from "../features/blessingSheet/feature";
import { champion } from "../features/champion/feature";
import { club } from "../features/club/feature";
import { clubChampion } from "../features/clubChampion/feature";
import { contest } from "../features/contest/feature";
import { dailyGoals } from "../features/dailyGoals/feature";
import { doublePenetration } from "../features/doublePenetration/feature";
import { eventMarks } from "../features/eventMarks/feature";
import { gear } from "../features/gear/feature";
import { girlPage } from "../features/girlPage/feature";
import { haremList } from "../features/haremList/feature";
import { labyrinth } from "../features/labyrinth/feature";
import { league } from "../features/league/feature";
import { livelyScene } from "../features/livelyScene/feature";
import { loveRaids } from "../features/loveRaids/feature";
import { market } from "../features/market/feature";
import { pachinko } from "../features/pachinko/feature";
import { pathOfAttraction } from "../features/pathOfAttraction/feature";
import { pathOfGlory } from "../features/pathOfGlory/feature";
import { pathOfValor } from "../features/pathOfValor/feature";
import { pentaDrill } from "../features/pentaDrill/feature";
import { placeOfPower } from "../features/placeOfPower/feature";
import { season } from "../features/season/feature";
import { seasonal } from "../features/seasonal/feature";
import { seasonTarget } from "../features/seasonTarget/feature";
import { team } from "../features/team/feature";
import { ConfigHelper } from "../game/ConfigHelper";
import { isDoublePenetrationAddress } from "../game/doublePenetrationPage";
import { readDisplayedEventId } from "../game/eventPage";
import { readSecondsToLeagueEnd } from "../game/leaguePage";
import { isPathOfAttractionAddress } from "../game/pathOfAttractionPage";
import { afterPageDrawn } from "../mechanics/afterPageDrawn";
import { showTeamTools } from "../mechanics/championTeam";
import { limitToOneReading, readBoostersFromMarket } from "../mechanics/equippedBoosters";
import { mythicEventEnabled, plusEventEnabled } from "../mechanics/eventGirls";
import { findEventKind, isEventReadable } from "../mechanics/eventKinds";
import { visitEvent } from "../mechanics/eventVisit";
import { isFeatureUnlocked } from "../mechanics/featureGate";
import { updateHaremSize } from "../mechanics/haremSize";
import { endHaremToolRun, toolAction, toolMode } from "../mechanics/haremToolRun";
import { captureOpponentSnapshot } from "../mechanics/leagueOpponents";
import { hideClaimedTiers, showPotionsPathRecap } from "../mechanics/potionsPath";
import { fillHHPopUp, isDisplayedHHPopUp, maskHHPopUp } from "../ui/HHPopup";
import { getTextForUI } from "../ui/i18n/getTextForUI";
import { isBoosterStatusNeeded } from "./boosterStatus";
import {
    clubChampionButtonEnabled,
    hideClaimedEnabled,
    marketToolsEnabled,
    powerCalcEnabled,
    rewardsRecapEnabled,
} from "./pageSettings";
import { showTeamSelectionButton } from "./teamSelection";
import { workPauseControl } from "./workPause";

const getText = (labelId: string): string => getTextForUI(labelId, "elementText");
const getTooltip = (labelId: string): string => getTextForUI(labelId, "tooltip");

const scriptPopup: ScriptPopup = {
    open: fillHHPopUp,
    close: maskHHPopUp,
    isOpen: () => Boolean(isDisplayedHHPopUp()),
};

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
const continueTeamRunOnce = callItOnce(() => haremList.continueTeamRun(getText));
// Same lifetime: a run of the harem tools takes one step per load of a girl's page.
const continueRunOnce = callItOnce(() => girlPage.continueRun(getText, workPauseControl));
// Same lifetime: awakening the girls of a team takes one step per load of a girl's page.
const continueAwakeningRunOnce = callItOnce(girlPage.continueAwakeningRun);
// Same lifetime: the grade of a girl is paid for once per page load.
const payGradeQuestOnce = callItOnce(girlPage.payGradeQuest);
// Same lifetime: the menu of a girl is added once per page load.
const showGirlMenuOnce = callItOnce(() => girlPage.showMenu(getText, getTooltip, scriptPopup));
// Same lifetime: the scroll hint of the team list follows the clicks by itself.
const showScrollHintOnce = callItOnce(() => team.showScrollHint(getText));

/** Runs on every tick: draws what is missing and hides what has been claimed since. */
function drawPathOfAttractionPage(): void {
    if (hideClaimedEnabled.read()) afterPageDrawn(pathOfAttraction.hideClaimedRewards);
    if (rewardsRecapEnabled.read()) pathOfAttraction.showOpenRewards(getText);
    pathOfAttraction.showCollectAllButton(getText, getTooltip);
}

async function runPathOfAttractionPage(): Promise<void> {
    if (!isPathOfAttractionAddress()) return;
    logHHAuto("On path of attraction event.");
    // The shortcut to the club champion is a display choice and gates nothing
    // but itself: collecting does not hang on it (#1816).
    if (ConfigHelper.getHHScriptVars("isEnabledClubChamp", false) && clubChampionButtonEnabled.read())
    {
        pathOfAttraction.showClubChampionButtons(getText);
    }
    await pathOfAttraction.resumeCollecting();
}

async function runLivelyScenePage(): Promise<void> {
    livelyScene.showCollectAllButton(getText, getTooltip);
    if (rewardsRecapEnabled.read()) livelyScene.showOpenRewards();
    await livelyScene.resumeCollecting();
}

function showDoublePenetrationPage(): void {
    if (!isDoublePenetrationAddress()) return;
    logHHAuto("On Double penetration event.");
    if (clubChampionButtonEnabled.read() && ConfigHelper.getHHScriptVars("isEnabledClubChamp", false))
    {
        doublePenetration.showClubChampionButtons(getText);
    }
    if (rewardsRecapEnabled.read()) doublePenetration.showOpenRewards(getText, getTooltip);
}

function handleEventPage(): void {
    const eventID = readDisplayedEventId();
    if (eventID === '') return;

    if (plusEventEnabled.read() || mythicEventEnabled.read())
    {
        // Reads a tab once per page load and again only when it is
        // due, so calling it on every tick is safe.
        visitEvent(eventID);
        eventMarks.onPage(getText);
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

export async function handlePageSpecific(ctx: AutoLoopContext): Promise<void> {
    // The result of a season target that ended follows the player to every page.
    seasonTarget.onPage(getText);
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
            if (powerCalcEnabled.read()) league.onPage(getText, getTooltip);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDSeasonArena"):
            // Not right after a fight of the script.
            if (powerCalcEnabled.read() && ctx.lastActionPerformed !== "season") season.showChosenOpponent();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDSeason"):
            seasonTarget.showStartButton(getText, getTooltip, scriptPopup);
            if (!seasonClaimedHidden)
            {
                seasonClaimedHidden = true;
                if (hideClaimedEnabled.read()) season.hideClaimedRewards();
            }
            season.onPage();
            if (rewardsRecapEnabled.read()) season.showOpenRewards(getText);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPentaDrillArena"):
            if (powerCalcEnabled.read()) pentaDrill.showChosenOpponent();
            pentaDrill.showRestoreButton(getText, getTooltip);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPentaDrill"):
            pentaDrill.onPage();
            if (rewardsRecapEnabled.read()) pentaDrill.showOpenRewards(getText);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDEvent"):
            handleEventPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDBossBang"):
            // The boss-bang fight loop is driven by the handleBossBangFight
            // pipeline block, which holds the scheduler slot on this page so no
            // other block navigates away mid-sequence (issue #1455). No
            // page-specific driver here.
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPoA"):
            if (hideClaimedEnabled.read()) afterPageDrawn(pathOfAttraction.hideClaimedRewards);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPowerplacemain"):
            placeOfPower.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDDailyGoals"):
        case ConfigHelper.getHHScriptVars("pagesIDMissions"):
            afterPageDrawn(dailyGoals.onPage);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDShop"):
            if (marketToolsEnabled.read())
            {
                market.showSellTools(getText, getTooltip);
                // Same gate as the sell tools: both live on the armor tab of
                // the market and are manual, player-triggered actions.
                gear.showGearMenu(getText, getTooltip, scriptPopup, workPauseControl);
            }
            if (isBoosterStatusNeeded()) {
                limitToOneReading();
                afterPageDrawn(readBoostersFromMarket, 200);
            }
            market.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDHome"):
            afterPageDrawn(season.addMarks);
            afterPageDrawn(pathOfValor.addMarks);
            afterPageDrawn(pathOfGlory.addMarks);
            if (!completedEventsMarked)
            {
                completedEventsMarked = true;
                afterPageDrawn(() => eventMarks.addMarks(getTooltip));
            }
            blessingSheet.onPage(getText);
            team.onHomePage();
            dailyGoals.addMarks();

            // A run of the harem tools the player walked away from must not go
            // on with the next girl page.
            if (!haremToolRunEnded)
            {
                haremToolRunEnded = true;
                endHaremToolRun();
            }

            ads.onHomePage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDHarem"):
            haremList.showTools(getText, getTooltip, scriptPopup);
            ctx.busy = await continueTeamRunOnce();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDGirlPage"):
            // Where the game lands after a girl item reached level 10; a
            // no-op unless Level-up gear left a queue.
            gear.continueGirlUpgrade(workPauseControl);
            showGirlMenuOnce();
            girlPage.showSkillButtons(getText, getTooltip);
            ctx.busy = await continueAwakeningRunOnce() || await continueRunOnce();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPachinko"):
            pachinko.showStartButton(getText, getTooltip, scriptPopup);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDEditTeam"):
            showTeamSelectionButton({ getText, getTooltip, popup: scriptPopup, workPause: workPauseControl });
            haremList.showExportButton(getText, getTooltip);
            updateHaremSize();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDBattleTeams"):
            showScrollHintOnce();
            gear.onPage();
            haremList.showExportButton(getText, getTooltip);
            updateHaremSize();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDWaifu"):
            haremList.showExportButton(getText, getTooltip);
            updateHaremSize();
            ctx.busy = await continueTeamRunOnce();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDContests"):
            afterPageDrawn(dailyGoals.onPage);
            contest.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPoV"):
            if (hideClaimedEnabled.read()) hideClaimedTiers();
            pathOfValor.onPage();
            if (rewardsRecapEnabled.read()) showPotionsPathRecap(getText('rewardsToCollectTitle'));
            break;
        case ConfigHelper.getHHScriptVars("pagesIDPoG"):
            if (hideClaimedEnabled.read()) hideClaimedTiers();
            pathOfGlory.onPage();
            if (rewardsRecapEnabled.read()) showPotionsPathRecap(getText('rewardsToCollectTitle'));
            break;
        case ConfigHelper.getHHScriptVars("pagesIDSeasonalEvent"):
            if (hideClaimedEnabled.read()) seasonal.hideClaimedRewards();
            if (rewardsRecapEnabled.read()) seasonal.showOpenRewards(getText, getTooltip);
            seasonal.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDChampionsMap"):
            afterPageDrawn(() => { champion.onPage(); });
            break;
        case ConfigHelper.getHHScriptVars("pagesIDChampionsPage"):
            showTeamTools(getText, getTooltip);
            break;
        case ConfigHelper.getHHScriptVars("pagesIDClubChampion"):
            showTeamTools(getText, getTooltip);
            clubChampion.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDQuest"): {
            const action = toolAction.read();
            if (toolMode.read() && (action === "affection" || action === "levelup")) {
                ctx.busy = payGradeQuestOnce();
            }
            break;
        }
        case ConfigHelper.getHHScriptVars("pagesIDClub"):
            club.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDLoveRaid"):
            loveRaids.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDLabyrinth"):
            if (powerCalcEnabled.read()) labyrinth.onPage();
            break;
        case ConfigHelper.getHHScriptVars("pagesIDEditLabyrinthTeam"):
            labyrinth.showTeamEditorTools(getText, getTooltip);
            break;
    }
}
