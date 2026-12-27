// debugDialog.ts -- the popup behind the debug button of the settings menu: save
// the debug log, reset a timer, delete stored values.
import { deleteAllValues, deleteTempValues } from "../core/state/storedValues";
import { setTimer, Timers } from "../core/timers/timers";
import { safeReload } from "../game/PageNavigationService";
import { getTimeLeft } from "../mechanics/timeLeft";
import { saveDebugLog } from "./debugLogFile";
import { fillHHPopUp, maskHHPopUp } from "./HHPopup";
import { getTextForUI } from "./i18n/getTextForUI";

export function showDebugDialog(): void {
    fillHHPopUp("DebugMenu", getTextForUI("DebugMenu", "elementText"), buildContent());
    $("#DeleteTempVars").on("click", function(){
        deleteTempValues();
        // safeReload waits for any in-flight game AJAX (e.g. an ongoing
        // autoLoop tick) to settle before reloading; otherwise the
        // user-triggered reload could cancel an open POST and leave the
        // server with a half-applied state.
        safeReload();
    });
    $("#ResetAllVars").on("click", function(){
        deleteAllValues();
        safeReload();
    });
    $("#saveDebug").on("click", saveDebugLog);

    const timerSelector = <HTMLSelectElement>document.getElementById("timerResetSelector");
    $("#timerResetButton").on("click", () => resetSelectedTimer(timerSelector));
    $(timerSelector).on("change", () => showTimeLeft(timerSelector));
    fillTimerSelector(timerSelector);
}

function buildContent(): string {
    return '<div style="padding:10px; display:flex;flex-direction:column">'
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
    +  '</div>';
}

/** A first option that says what the list is for, then one for each timer. */
function fillTimerSelector(selector: HTMLSelectElement): void {
    const names = [getTextForUI("timerResetSelector", "elementText"), ...Object.keys(Timers)];
    if (names.length === 1) names.push(getTextForUI("timerResetNoTimer", "elementText"));
    names.forEach((name, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.text = name;
        selector.add(option);
    });
}

/** The name of the chosen timer, null when the choice is one of the two texts. */
function readSelectedTimer(selector: HTMLSelectElement): string | null {
    const text = selector.options[selector.selectedIndex].text;
    const isTimer = text !== getTextForUI("timerResetNoTimer", "elementText")
        && text !== getTextForUI("timerResetSelector", "elementText");
    return isTimer ? text : null;
}

function showTimeLeft(selector: HTMLSelectElement): void {
    const name = readSelectedTimer(selector);
    $("#timerLeftTime").text(name === null ? getTextForUI("timerResetNoTimer", "elementText") : getTimeLeft(name));
}

function resetSelectedTimer(selector: HTMLSelectElement): void {
    const name = readSelectedTimer(selector);
    if (name === null) return;
    const sMenu = document.getElementById("sMenu");
    if (sMenu != null) sMenu.style.display = "none";
    maskHHPopUp();
    setTimer(name, 0);
    selector.selectedIndex = 0;
}
