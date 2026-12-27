// MenuWidgets.ts
//
// Options rendering: small, reusable HTML builders that turn a text/input id
// into a labelled menu row (button, toggle switch, dropdown, text input,
// optionally with an icon). These are pure string-producing helpers of the menu
// DOM template (MenuTemplate). What a text field accepts and whether a switch
// has the koban colour comes from the declaration of the setting (menuValues).

import { selectRow } from "../../core/selectRow";
import { switchRow } from "../../core/switchRow";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getTextForUI } from "../i18n/getTextForUI";
import { findFieldPattern, isKobanSwitch } from "./menuValues";

/** The attributes of a text field that is checked; none for a field that accepts anything. */
export function checkedFieldAttributes(inputId: string): string {
    const pattern = findFieldPattern(inputId);
    return pattern === undefined ? '' : `required pattern="${pattern}" `;
}

/**
 * `labelPrefix` is prepended to the translated label -- meant for a step
 * number, which reads the same in every language and so stays out of the
 * translations. No caller passes one at present.
 */
export function hhButton(textKeyId: string, buttonId: string, mainStyle='', labelSyle='', labelPrefix=''){
    return `<div ${mainStyle ? 'style="' + mainStyle + '"' : '' } class="tooltipHH" >`
                +`<span class="tooltipHHtext">${getTextForUI(textKeyId,"tooltip")}</span>`
                + `<label ${labelSyle ? 'style="' + labelSyle + '"' : '' } class="myButton" id="${buttonId}">${labelPrefix}${getTextForUI(textKeyId,"elementText")}</label>`
            +`</div>`;
}

/**
 * `disabledBy` names another switch that takes this row out of play while it
 * is on -- two settings that contradict each other, where the panel would
 * otherwise offer both and only the code would know which one wins. The row
 * is greyed and its checkbox disabled by refreshMenuState(); the stored value
 * is untouched, so it returns as it was when the other switch goes off.
 */
export function hhMenuSwitch(textKeyAndInputId: string, isEnabledDivId='', isStylingSwitch=false, disabledBy=''){
    return switchRow(textKeyAndInputId, getTextForUI(textKeyAndInputId,"elementText"), getTextForUI(textKeyAndInputId,"tooltip"),
        { rowId: isEnabledDivId, isKobanSwitch: isKobanSwitch(textKeyAndInputId), isStylingSwitch, disabledBy });
}

export function hhMenuSwitchWithImg(textKeyAndInputId: string, imgPath: string) {
    return `<div class="labelAndButton">`
        +`<span class="HHMenuItemName">${getTextForUI(textKeyAndInputId,"elementText")}</span>`
        +`<div class="imgAndObjectRow">`
            +`<img class="iconImg" src="${ConfigHelper.getHHScriptVars("baseImgPath")}/${imgPath}" />`
            +`<div style="padding-left:5px">`
                +`<div class="tooltipHH">`
                    +`<span class="tooltipHHtext">${getTextForUI(textKeyAndInputId,"tooltip")}</span>`
                    +`<label class="switch"><input id="${textKeyAndInputId}" type="checkbox"><span class="slider round ${isKobanSwitch(textKeyAndInputId) ? 'kobans' : ''}"></span></label>`
                +`</div>`
            +`</div>`
        +`</div>`
    +`</div>`;
}

export function hhMenuSelect(textKeyAndInputId: string, inputStyle = '', options = '') {
    return selectRow(textKeyAndInputId, getTextForUI(textKeyAndInputId,"elementText"), getTextForUI(textKeyAndInputId,"tooltip"),
        { style: inputStyle, options });
}

export function hhMenuInput(textKeyAndInputId: string, inputStyle='', inputClass='', inputMode='text') {
    return `<div class="labelAndButton">`
        +`<span class="HHMenuItemName">${getTextForUI(textKeyAndInputId,"elementText")}</span>`
        +`<div class="tooltipHH">`
            +`<span class="tooltipHHtext">${getTextForUI(textKeyAndInputId,"tooltip")}</span>`
            +`<input id="${textKeyAndInputId}" class="${inputClass}" style="${inputStyle}" ${checkedFieldAttributes(textKeyAndInputId)}type="text" inputMode="${inputMode}">`
        +`</div>`
    +`</div>`;
}

export function hhMenuInputWithImg(textKeyAndInputId: string, inputStyle: string, imgPath: string, inputMode='text', inputClass='') {
    let htmlRet = `<div class="labelAndButton">`
        +`<span class="HHMenuItemName">${getTextForUI(textKeyAndInputId,"elementText")}</span>`
        +`<div class="imgAndObjectRow">`;
    if (imgPath && imgPath.indexOf('images/') >= 0) {
    htmlRet +=`<img class="iconImg" src="/${imgPath}" />`
    }else {
    htmlRet += `<img class="iconImg" src="${ConfigHelper.getHHScriptVars("baseImgPath")}/${imgPath}" />`
    }
    htmlRet +=
            `<div style="padding-left:5px">`
                +`<div class="tooltipHH">`
                    +`<span class="tooltipHHtext">${getTextForUI(textKeyAndInputId,"tooltip")}</span>`
                    +`<input class="${inputClass}" style="${inputStyle}" id="${textKeyAndInputId}" ${checkedFieldAttributes(textKeyAndInputId)}type="text" inputMode="${inputMode}">`
                +`</div>`
            +`</div>`
        +`</div>`
    +`</div>`;
    return htmlRet;
}
