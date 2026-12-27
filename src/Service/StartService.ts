// StartService.ts
//
// One-time initialization that runs when the script first loads on a
// game page. Responsibilities:
//
//   - Stored values: runs the reset after an update (app/scriptUpdate.ts)
//     and the migration of old settings (app/settingsMigration.ts), then
//     sets the defaults (core/state/defaults.ts)
//   - Menu setup: creates the HHAuto settings menu, populates
//     dynamic dropdowns (troll targets, league sort, labyrinth),
//     and binds all event handlers
//   - UI injection: adds the pInfo overlay, hides cross-game promo
//     banners, moves ads, and sets up the debug dialog
//   - Auto-loop start: restores timers from storage, applies
//     defaults, then kicks off the first autoLoop() call
//
// startScript() is called once by src/index.ts. Whether the page is ready for
// all this is decided in app/boot.ts, which then calls setUpScript().
//
// Used by: src/index.ts (entry point)
import { nowMs } from "../core/clock";
import { migrateKeyPrefix } from "../core/storage/keyPrefix";
import { autoLoop, connectAutoLoop } from "../app/autoLoop";
import { bootScript, haltScript } from "../app/boot";
import { isBurstActive } from "../app/burst";
import { resetAfterUpdate } from "../app/scriptUpdate";
import { migrateOldSettings } from "../app/settingsMigration";
import { ConfigHelper } from "../game/ConfigHelper";
import { safeReload } from "../game/PageNavigationService";
import { ads } from "../features/ads/feature";
import { heroStats } from "../features/heroStats/feature";
import { getHHVars } from "../game/gameVars";
import { readNutakuData } from "../game/pageData";
import { addEventsOnMenuItems, applyMenuLayout, getMenu, getMenuValues, HHMenu, initMenuTabs, maskInactiveMenus, setMenuValues, switchHHMenuButton } from "../Helper/HHMenuHelper";
import { applyMenuDensity, bindMenuStateUpdates, refreshMenuState } from "../Helper/menu/MenuTabs";
import { manageTranslationPopUp } from "../Helper/LanguageHelper";
import { getTextForUI } from "../ui/i18n/getTextForUI";
import { getPage } from "../game/PageHelper";
import { watchHistoryRestore } from "../game/pageHistory";
import { debugDeleteAllVars, debugDeleteTempVars, saveHHStoredVarsDefaults, saveHHVarsSettingsAsJSON } from "../Helper/StorageHelper";
import { setDefaults } from "../core/state/defaults";
import { deleteStoredValue, getStoredJSON, getStoredValue, setStoredValue } from "../core/storage/storage";
import { getTimeLeft } from "../mechanics/timeLeft";
import { restoreTimers, setTimer, Timers } from "../core/timers/timers";
import { club } from "../features/club/feature";
import { contest } from "../features/contest/feature";
import { dailyGoals } from "../features/dailyGoals/feature";
import { checkNavigationAnswer } from "../mechanics/eventCleanup";
import { listenToGameAnswers } from "../mechanics/gameAnswers";
import { toolMode } from "../mechanics/haremToolRun";
import { league } from "../features/league/feature";
import { buyListValidationMessage } from "../features/market/buyList";
import { market } from "../features/market/feature";
import { missions } from "../features/missions/feature";
import { monthlyCard } from "../features/monthlyCard/feature";
import { placeOfPower } from "../features/placeOfPower/feature";
import { findLastTroll, getMainTrollOfWorld, isMainAdventure, mainWorld } from "../mechanics/trolls";
import { fillHHPopUp, maskHHPopUp } from "../ui/HHPopup";
import { importLegacyLog } from "../core/log/logStore";
import { logHHAuto } from "../core/log/log";
import { saveHHDebugLog } from "../Utils/DebugLogExport";
import { myfileLoad_onChange, replaceCheatClick } from "../Utils/Utils";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { HHAuto_inputPattern } from "../config/InputPattern";
import { SK, TK } from "../config/StorageKeys";
import { createPInfo, updateData } from "./InfoService";
import { FeaturePopupService } from "./FeaturePopupService";
import { SurveyService } from "./SurveyService";
import { PipelineOrderService } from "./PipelineOrderService";
import { MenuOrderService } from "./MenuOrderService";
import { bindMouseEvents, mousePauseEnabled } from "../core/scheduler/mousePause";
import { disableToolTipsDisplay, enableToolTipsDisplay, manageToolTipsDisplay } from "./TooltipService";

// Menu fields that need a check the HTML pattern cannot express. The value is
// the message that turns the input red; "" means fine.
const EXTRA_FIELD_VALIDATORS: Record<string, (value: string) => string> = {
    autoBuyBoostersFilter: buyListValidationMessage,
};

// Cold-start delay (issue #1598).
//
// After a long inactivity (PC hibernation, tab in background, slow page
// load) the very first AJAX call from this script tab can hit a
// rate-limited server window. We delay the initial autoLoop tick by a
// few seconds when the last recorded activity is older than the
// threshold below, giving the page time to settle before any module
// fires a navigation.
const COLD_START_THRESHOLD_MS = 60 * 1000;
const COLD_START_DELAY_MS = 4000;
const NORMAL_START_DELAY_MS = 1000;

/** Asks for an issue when the script runs on a host that is no known game. */
export function showUnknownGamePopup(hostname: string)
{
    const gameID = $('body[page][id]').attr('id');
    fillHHPopUp("unknownURL","Game URL unknown",'<p>This HH URL is unknown to the script.<br>To add it please open an issue in <a href="https://github.com/OldRon1977/HHauto/issues" target="_blank">Github</a> with following informations : <br>Hostname : '+hostname+'<br>gameID : '+gameID+'<br>You can also use this direct link : <a  target="_blank" href="https://github.com/OldRon1977/HHauto/issues/new?template=enhancement_request.md&title=Support%20for%20'+hostname+'&body=Please%20add%20new%20URL%20with%20these%20infos%20%3A%20%0A-%20hostname%20%3A%20'+hostname+'%0A-%20gameID%20%3A%20'+gameID+'%0AThanks">Github issue</a></p>');
}

/** What the loop shows in the info panel and on the menu button. */
export function connectLoopToMenu(): void
{
    connectAutoLoop({ refreshPanel: updateData, showActivity: switchHHMenuButton });
}

export function startScript(): void
{
    // Before the wait for the hero: a page without hero data kicks the loop meanwhile.
    connectLoopToMenu();
    bootScript({ saveDebugLog: saveHHDebugLog, onHeroLoaded: setUpScript });
}

function setUpScript(): void {
    resetAfterUpdate(debugDeleteTempVars);
    club.onStart();
    Object.assign(HHAuto_inputPattern, monthlyCard.readInputPatterns());
    replaceCheatClick();
    migrateKeyPrefix();
    // A log written by 8.10.46 or older lives in the same tab as the reload
    // that brings this version in -- carry it into the ring instead of
    // dropping the session the user was collecting (#1841 log volume).
    importLegacyLog();
    
    const id_world = getHHVars('Hero.infos.questing.id_world');
    if (isMainAdventure()) mainWorld.write(id_world);
    else setStoredValue(HHStoredVarPrefixKey + TK.SideAdventureWorldID, id_world);
    // The key before Temp_MainWorld. On Pornstar, Gay and Trans Pornstar Harem it may hold
    // a side world (issue #1964), so it is dropped, not carried over. A
    // one-time cleanup: remove this line once the release has gone out.
    localStorage.removeItem(HHStoredVarPrefixKey + 'Temp_MainAdventureWorldID');

    league.onStart();

    $('.redirect.gay').hide();
    $('.redirect.comix').hide();

    $('#starter_offer').hide();
    $('#starter_offer_background').hide();

    restoreTimers();

    migrateOldSettings();
    setDefaults();

    if (mousePauseEnabled.read()) {
        bindMouseEvents();
    }

    const hhAutoMenu = new HHMenu();
    $('#contains_all').prepend(getMenu());

    hhAutoMenu.createMenuButton();
    addEventsOnMenuItems();

    $("#showTooltips").on("change",() => {
        if ((<HTMLInputElement>$("#showTooltips")[0]).checked)
        {
            enableToolTipsDisplay(true);
        }
        else
        {
            disableToolTipsDisplay(true);
        }
    });

    const pInfoDiv = createPInfo();

    if(
        getPage()==ConfigHelper.getHHScriptVars("pagesIDMissions")
    || getPage()==ConfigHelper.getHHScriptVars("pagesIDContests")
    || getPage()==ConfigHelper.getHHScriptVars("pagesIDPowerplacemain")
    || getPage()==ConfigHelper.getHHScriptVars("pagesIDDailyGoals")
    )
    {
        contest.addStyles();
        placeOfPower.addStyles();
        dailyGoals.addStyles();
        setTimeout(dailyGoals.addMarks, 500);
        missions.addStyles();
    }

    ads.addStyles();

    listenToGameAnswers();

    $('#contains_all').append(pInfoDiv);
    maskInactiveMenus();
    // After masking: an area whose groups are all hidden on this game loses its
    // tab button, so this has to know what maskInactiveMenus() just hid.
    initMenuTabs();

    // Add auto troll options
    let lastTrollIdAvailable:number = -1;
    if (isMainAdventure()) {
        lastTrollIdAvailable = findLastTroll();
    } else {
        // The main trolls follow the main world; the side trolls get their own
        // section of the menu. Without a stored main world every main troll is
        // listed: the game is only being asked which are open, and a menu
        // without the saved choice would lose it. A troll that is not open is
        // not fought (isTrollAvailable).
        const world = mainWorld.read();
        lastTrollIdAvailable = world > 0
            ? getMainTrollOfWorld(world)
            : ConfigHelper.getHHScriptVars("trollzList").length - 1;
    }
    hhAutoMenu.fillTrollSelectMenu(lastTrollIdAvailable);
    hhAutoMenu.fillLoveRaidSelectMenu();
    hhAutoMenu.fillRaidStarsMenu();
    hhAutoMenu.fillSeasonFocusMenu();

    // Add league options
    hhAutoMenu.fillLeagueSelectMenu();
    hhAutoMenu.fillLeaguSortMenu();
    hhAutoMenu.fillLabyDifficultyMenu();
    hhAutoMenu.fillLabyPathMenu();

    setMenuValues();
    getMenuValues();
    // Only now do the checkboxes carry their stored state, so this is the
    // earliest point at which the block marks and rail badges can be real.
    refreshMenuState();
    bindMenuStateUpdates();
    applyMenuDensity(getStoredValue(HHStoredVarPrefixKey + SK.menuCompact) === "true");
    manageToolTipsDisplay();

    $("#git").on("click", function(){ window.open("https://github.com/OldRon1977/HHauto/wiki"); });
    $("#ReportBugs").on("click", function(){ window.open("https://github.com/OldRon1977/HHauto/issues?q=is%3Aissue+is%3Aopen+sort%3Aupdated-desc"); });
    $("#loadConfig").on("click", function(){
        const LoadDialog='<p>After you select the file the settings will be automatically updated.</p><p> If nothing happened, then the selected file contains errors.</p><p id="LoadConfError"style="color:#f53939;"></p><p><label><input type="file" id="myfile" accept=".json" name="myfile"> </label></p>';
        fillHHPopUp("loadConfig",getTextForUI("loadConfig","elementText"), LoadDialog);
        $('#myfile').on('change', myfileLoad_onChange);

    });
    $("#saveConfig").on("click", saveHHVarsSettingsAsJSON);
    $("#saveDefaults").on("click", saveHHStoredVarsDefaults);
    $("#DebugMenu").on("click", function(){
        const debugDialog =   '<div style="padding:10px; display:flex;flex-direction:column">'
        +    '<p>HHAuto : v'+GM_info.script.version+'</p>'
        +    '<p>'+getTextForUI("DebugFileText","elementText")+'</p>'
        +    '<div style="display:flex;flex-direction:row">'
        +     '<div class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("saveDebug","tooltip")+'</span><label class="myButton" id="saveDebug">'+getTextForUI("saveDebug","elementText")+'</label></div>'
        +    '</div>'
        +    '<p>'+getTextForUI("DebugResetTimerText","elementText")+'</p>'
        +    '<div style="display:flex;flex-direction:row">'
        +     '<div style="padding-right:30px"class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("timerResetButton","tooltip")+'</span><label class="myButton" id="timerResetButton">'+getTextForUI("timerResetButton","elementText")+'</label></div>'
        +     '<div style="padding-right:10px" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("timerResetSelector","tooltip")+'</span><select id="timerResetSelector"></select></div>'
        +     '<div class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("timerLeftTime","tooltip")+'</span><span id="timerLeftTime">'+getTextForUI("timerResetNoTimer","elementText")+'</span></div>'
        +    '</div>'
        +    '<p>'+getTextForUI("DebugOptionsText","elementText")+'</p>'
        +    '<div style="display:flex;flex-direction:row">'
        +     '<div style="padding-right:30px" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("DeleteTempVars","tooltip")+'</span><label class="myButton" id="DeleteTempVars">'+getTextForUI("DeleteTempVars","elementText")+'</label></div>'
        +     '<div class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("ResetAllVars","tooltip")+'</span><label class="myButton" id="ResetAllVars">'+getTextForUI("ResetAllVars","elementText")+'</label></div>'
        +    '</div>'
        +  '</div>'
        fillHHPopUp("DebugMenu",getTextForUI("DebugMenu","elementText"), debugDialog);
        $("#DeleteTempVars").on("click", function(){
            debugDeleteTempVars();
            // C1: safeReload waits for any in-flight game AJAX (e.g. an
            // ongoing autoLoop tick) to settle before reloading; otherwise
            // the user-triggered reload could cancel an open POST and
            // leave the server with a half-applied state.
            safeReload();
        });
        $("#ResetAllVars").on("click", function(){
            debugDeleteAllVars();
            safeReload();
        });
        $("#saveDebug").on("click", saveHHDebugLog);

        $("#timerResetButton").on("click", function(){
            const timerSelector = <HTMLSelectElement>document.getElementById("timerResetSelector");
            if (timerSelector.options[timerSelector.selectedIndex].text !== getTextForUI("timerResetNoTimer","elementText") && timerSelector.options[timerSelector.selectedIndex].text !== getTextForUI("timerResetSelector","elementText"))
            {
                const sMenu = document.getElementById("sMenu");
                if(sMenu != null) sMenu.style.display = "none";
                maskHHPopUp();
                setTimer(timerSelector.options[timerSelector.selectedIndex].text,0);
                timerSelector.selectedIndex = 0;
            }
        });
        $(document).on('change',"#timerResetSelector", function() {
            const timerSelector = <HTMLSelectElement>document.getElementById("timerResetSelector");
            if (timerSelector.options[timerSelector.selectedIndex].text !== getTextForUI("timerResetNoTimer","elementText")  && timerSelector.options[timerSelector.selectedIndex].text !== getTextForUI("timerResetSelector","elementText"))
            {
                $("#timerLeftTime").text(getTimeLeft(timerSelector.options[timerSelector.selectedIndex].text));
            }
            else
            {
                $("#timerLeftTime").text( getTextForUI("timerResetNoTimer","elementText"));
            }
        });
        // Add Timer reset options
        const timerOptions = <HTMLSelectElement>document.getElementById("timerResetSelector");
        var countTimers=0;
        const optionElement = document.createElement("option");
        optionElement.value = countTimers+'';
        optionElement.text = getTextForUI("timerResetSelector","elementText");
        countTimers++;
        timerOptions.add(optionElement);

        for (const i2 in Timers) {
            const optionElement = document.createElement("option");
            optionElement.value = countTimers+'';
            countTimers++;
            optionElement.text = i2;
            timerOptions.add(optionElement);
        };

        if(countTimers === 1)
        {
            const optionElement = document.createElement("option");
            optionElement.value = countTimers+'';
            optionElement.text = getTextForUI("timerResetNoTimer","elementText");
            timerOptions.add(optionElement);
        }

    });

    document.querySelectorAll("div#sMenu input[pattern]").forEach((currentInputElement) =>
                                                                  {
        const currentInput = <HTMLInputElement>currentInputElement;
        // A pattern cannot say "no code twice", so the one field where a
        // repeat is ambiguous gets a second opinion before every check
        // (#1844). setCustomValidity feeds straight into checkValidity, so
        // the red below needs no special case.
        const extraCheck = EXTRA_FIELD_VALIDATORS[currentInput.id];
        const applyExtraCheck = () => {
            if (extraCheck) currentInput.setCustomValidity(extraCheck(currentInput.value));
        };
        currentInput.addEventListener('input', () => {
            currentInput.style.backgroundColor = "";
            applyExtraCheck();
            currentInput.checkValidity();
        });

        currentInput.addEventListener('invalid', () => {
            currentInput.style.backgroundColor = "red";
        });
        applyExtraCheck();
        currentInput.checkValidity();
    });



    // Don't re-enable autoLoop if a harem tool flow (Stuff Team, Give XP, etc.)
    // is in progress — these multi-page flows rely on autoLoop staying disabled
    // to prevent action handlers from interrupting with page navigations.
    if (!toolMode.read()) {
        setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "true");
    }
    if (typeof getStoredValue(HHStoredVarPrefixKey+TK.freshStart) == "undefined" || isNaN(Number(getStoredValue(HHStoredVarPrefixKey+TK.autoLoopTimeMili)))) {
        setDefaults(true);
    }

    if (isBurstActive())
    {
        market.onActiveStart();
        heroStats.onActiveStart();
    }

    if (readNutakuData() && window.top)
    {
        function Alive()
        {
            if(window.top) window.top.postMessage({ImAlive:true},'*');
            if (getStoredValue(HHStoredVarPrefixKey+TK.autoLoop) =="true")
            {
                setTimeout(Alive,2000);
            }
        }
        Alive();
    }
    if (getStoredJSON(HHStoredVarPrefixKey+TK.LastPageCalled, {page:'', dateTime:0}).page?.indexOf(".html") > 0 )
    {
        setStoredValue(HHStoredVarPrefixKey+TK.LastPageCalled, JSON.stringify({page:getPage(), dateTime:nowMs()}));
    }
    if (getStoredJSON(HHStoredVarPrefixKey+TK.LastPageCalled, {page:'', dateTime:0}).page === ConfigHelper.getHHScriptVars("pagesIDHome"))
    {
        deleteStoredValue(HHStoredVarPrefixKey+TK.LastPageCalled);
    }
    // getPage() is a pure read, so a bootstrap has to opt into halting on a
    // missing game root explicitly -- hence the `true` argument.
    if (getPage(true) === "")
    {
        haltScript("game root element missing on startup");
        return;
    }

    // Did the game serve the event tab the last navigation asked for (#1925)?
    checkNavigationAnswer();
    watchHistoryRestore();

    // Version-gated popups: show but don't block autoLoop
    if (FeaturePopupService.shouldShowPopup()) {
        FeaturePopupService.showPopup();
    }

    if (SurveyService.shouldShowSurvey()) {
        SurveyService.showSurveyPopup();
    }

    // Cold-start delay: if the script has been idle for a while (tab in
    // background, hibernation, slow first paint) give the page extra
    // time before the first navigation, otherwise the very first
    // gotoPage() can race the server's rate-limit window (issue #1598).
    let initialDelayMs: number = NORMAL_START_DELAY_MS;
    try {
        const last = getStoredJSON(HHStoredVarPrefixKey + TK.LastPageCalled, { page: '', dateTime: 0 });
        const lastTs = typeof last?.dateTime === 'number' ? last.dateTime : 0;
        if (lastTs > 0 && (nowMs() - lastTs) > COLD_START_THRESHOLD_MS) {
            initialDelayMs = COLD_START_DELAY_MS;
            logHHAuto('Cold start detected (last activity > ' + Math.round(COLD_START_THRESHOLD_MS/1000) + 's ago), delaying first autoLoop by ' + initialDelayMs + 'ms');
        }
    } catch { /* fall back to normal delay */ }
    setTimeout(autoLoop, initialDelayMs);

    // Manual survey button
    $("#settingsSurvey").on("click", function() {
        SurveyService.showSurveyPopup();
    });

    // Settings-area order (menu reorder) button
    $("#menuOrder").on("click", function() {
        MenuOrderService.showPopup();
    });

    // Menu density, and layout (tab rail vs one stacked list). Applied
    // immediately -- the panes keep their DOM, so nothing has to be rebuilt or
    // reloaded. The values themselves are persisted by the generic binding in
    // addEventsOnMenuItems.
    $("#menuCompact").on("change", function() {
        applyMenuDensity((<HTMLInputElement>this).checked);
    });
    $("#menuSingleColumn").on("change", function() {
        applyMenuLayout((<HTMLInputElement>this).checked);
    });

    // Block order (pipeline reorder) button
    $("#blockOrder").on("click", function() {
        PipelineOrderService.showPopup();
    });

    GM_registerMenuCommand(getTextForUI("translate","elementText"),manageTranslationPopUp);

};
