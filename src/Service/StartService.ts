// StartService.ts
//
// Builds what the player sees of the script, once per page load:
//
//   - the settings menu with its dropdowns (troll targets, league sort,
//     labyrinth) and event handlers
//   - the info panel and the debug dialog
//   - the popups for news and surveys
//
// startScript() is called once by src/index.ts. Whether the page is ready for
// all this is decided in app/boot.ts, which then calls setUpScript(). What the
// start does besides the menu is in app/pageStart.ts.
//
// Used by: src/index.ts (entry point)
import { connectAutoLoop } from "../app/autoLoop";
import { bootScript } from "../app/boot";
import { addFeatureStyles, beginPage, prepareStart, scheduleFirstTick } from "../app/pageStart";
import { ConfigHelper } from "../game/ConfigHelper";
import { safeReload } from "../game/PageNavigationService";
import { bindMenuStateUpdates, refreshMenuState } from "../ui/menu/blockMarks";
import { maskInactiveMenus } from "../ui/menu/inactiveMenus";
import { addMenuButton, showActivity } from "../ui/menu/menuButton";
import { showMenuOrder } from "../ui/menu/menuOrderPopup";
import {
    fillLabyrinthSelects, fillLeagueSelect, fillLeagueSortSelect, fillLoveRaidSelect,
    fillRaidStarsSelect, fillSeasonFocusSelect, fillTrollSelect,
} from "../ui/menu/menuSelects";
import { addEventsOnMenuItems, getMenuValues, setMenuValues } from "../ui/menu/MenuSettings";
import { applyMenuDensity, applyMenuLayout, initMenuTabs } from "../ui/menu/MenuTabs";
import { getMenu } from "../ui/menu/MenuTemplate";
import { compactMenuEnabled } from "../ui/menu/state";
import { manageTranslationPopUp } from "../Helper/LanguageHelper";
import { getTextForUI } from "../ui/i18n/getTextForUI";
import { debugDeleteAllVars, debugDeleteTempVars, saveHHStoredVarsDefaults, saveHHVarsSettingsAsJSON } from "../Helper/StorageHelper";
import { getTimeLeft } from "../mechanics/timeLeft";
import { setTimer, Timers } from "../core/timers/timers";
import { LABY_PATH_STRATEGIES } from "../features/labyrinth/plannedPath";
import { LABY_DIFFICULTY } from "../features/labyrinth/state";
import { buyListValidationMessage } from "../features/market/buyList";
import { monthlyCard } from "../features/monthlyCard/feature";
import { findLastTroll, getMainTrollOfWorld, isMainAdventure, mainWorld } from "../mechanics/trolls";
import { fillHHPopUp, maskHHPopUp } from "../ui/HHPopup";
import { isNewsDue, showNews } from "../ui/newsPopup";
import { isSurveyDue, showSurvey } from "../ui/surveyPopup";
import { saveHHDebugLog } from "../Utils/DebugLogExport";
import { myfileLoad_onChange } from "../Utils/Utils";
import { HHAuto_inputPattern } from "../config/InputPattern";
import { createPInfo, updateData } from "./InfoService";
import { showBlockOrder } from "../ui/blockOrderPopup";
import { showTooltips, tooltipsEnabled } from "../ui/tooltips";

// Menu fields that need a check the HTML pattern cannot express. The value is
// the message that turns the input red; "" means fine.
const EXTRA_FIELD_VALIDATORS: Record<string, (value: string) => string> = {
    autoBuyBoostersFilter: buyListValidationMessage,
};

/** Asks for an issue when the script runs on a host that is no known game. */
export function showUnknownGamePopup(hostname: string)
{
    const gameID = $('body[page][id]').attr('id');
    fillHHPopUp("unknownURL","Game URL unknown",'<p>This HH URL is unknown to the script.<br>To add it please open an issue in <a href="https://github.com/OldRon1977/HHauto/issues" target="_blank">Github</a> with following informations : <br>Hostname : '+hostname+'<br>gameID : '+gameID+'<br>You can also use this direct link : <a  target="_blank" href="https://github.com/OldRon1977/HHauto/issues/new?template=enhancement_request.md&title=Support%20for%20'+hostname+'&body=Please%20add%20new%20URL%20with%20these%20infos%20%3A%20%0A-%20hostname%20%3A%20'+hostname+'%0A-%20gameID%20%3A%20'+gameID+'%0AThanks">Github issue</a></p>');
}

/** What the loop shows in the info panel and on the menu button. */
export function connectLoopToMenu(): void
{
    connectAutoLoop({ refreshPanel: updateData, showActivity });
}

export function startScript(): void
{
    // Before the wait for the hero: a page without hero data kicks the loop meanwhile.
    connectLoopToMenu();
    bootScript({ saveDebugLog: saveHHDebugLog, onHeroLoaded: setUpScript });
}

function setUpScript(): void {
    prepareStart(debugDeleteTempVars);
    Object.assign(HHAuto_inputPattern, monthlyCard.readInputPatterns());

    $('#contains_all').prepend(getMenu(HHAuto_inputPattern));

    addMenuButton();
    addEventsOnMenuItems();

    $("#showTooltips").on("change",() => {
        showTooltips((<HTMLInputElement>$("#showTooltips")[0]).checked);
    });

    const pInfoDiv = createPInfo();

    addFeatureStyles();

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
    fillTrollSelect(lastTrollIdAvailable);
    fillLoveRaidSelect();
    fillRaidStarsSelect();
    fillSeasonFocusSelect();
    fillLeagueSelect();
    fillLeagueSortSelect();
    fillLabyrinthSelects({ difficulties: LABY_DIFFICULTY, pathStrategies: LABY_PATH_STRATEGIES });

    setMenuValues();
    getMenuValues();
    // Only now do the checkboxes carry their stored state, so this is the
    // earliest point at which the block marks and rail badges can be real.
    refreshMenuState();
    bindMenuStateUpdates();
    applyMenuDensity(compactMenuEnabled.read());
    showTooltips(tooltipsEnabled.read());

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

    if (!beginPage()) return;

    // Version-gated popups: show but don't block autoLoop
    if (isNewsDue()) showNews();
    if (isSurveyDue()) showSurvey();

    scheduleFirstTick();

    // Manual survey button
    $("#settingsSurvey").on("click", showSurvey);

    // Settings-area order (menu reorder) button
    $("#menuOrder").on("click", function() {
        showMenuOrder();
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
        showBlockOrder();
    });

    GM_registerMenuCommand(getTextForUI("translate","elementText"),manageTranslationPopUp);

};
