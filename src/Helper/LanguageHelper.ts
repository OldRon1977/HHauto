// LanguageHelper.ts
//
// The translation popup (manageTranslationPopUp): players translate the texts
// of the script on the game page and save them as a text file to send in.
//
// Used by: StartService.ts
import { nowMs } from "../core/clock";
import { fillHHPopUp } from "../Utils/HHPopup";
import { getLanguageCode } from "../game/language";
import { HHAuto_ToolTips } from "../ui/i18n/empty";
import { getTextForUI } from "../ui/i18n/getTextForUI";

export function manageTranslationPopUp()
{
    const HtmlIdPrefix = "HH_TranslateTo_";
    GM_addStyle('.tItems {border-collapse: collapse;text-align:center;vertical-align:middle;} '
                +'.tItems td,th {border: 1px solid #1B4F72;} '
                +'.tItemsColGroup {border: 3px solid #1B4F72;} '
                +'.tItemsTh1 {background-color: #2874A6;color: #fff;} '
                +'.tItemsTh2 {width: 25%;background-color: #3498DB;color: #fff;} '
                +'.tItemsTBody tr:nth-child(odd) {background-color: #85C1E9;} '
                +'.tItemsTBody tr:nth-child(even) {background-color: #D6EAF8;} '
                +'.tReworkedCell {background-color: gray} '
                +'.tEditableDiv:Empty {background-color:blue}');
    let translatePopUpContent = '<div">'+getTextForUI("saveTranslationText","elementText")+'</div>'
    +'<table class="tItems">'
    +' <colgroup class="tItemsColGroup">'
    +'  <col class="tItemsColRarity" span="2">'
    +' </colgroup>'
    +' <colgroup class="tItemsColGroup">'
    +'  <col class="tItemsColRarity" span="2">'
    +' </colgroup>'
    +' <thead class="tItemsTHead">'
    +'  <tr>'
    +'   <th class="tItemsTh1" colspan="2">'+"Text"+'</th>'
    +'   <th class="tItemsTh1" colspan="2">'+"Tooltip"+'</th>'
    +'  </tr>'
    +'  <tr>'
    +'   <th class="tItemsTh2">'+"English"+'</th>'
    +'   <th class="tItemsTh2">'+$('html')[0].lang+'</th>'
    +'   <th class="tItemsTh2">'+"English"+'</th>'
    +'   <th class="tItemsTh2">'+$('html')[0].lang+'</th>'
    +'  </tr>'
    +' </thead>'
    +' <tbody class="tItemsTBody">';

    const currentLanguage = getLanguageCode();
    for ( const item of Object.keys(HHAuto_ToolTips.en))
    {
        let reworkedClass = "";
        translatePopUpContent +='  <tr id="'+HtmlIdPrefix+item+'">';
        let currentEnElementText = HHAuto_ToolTips.en[item].elementText;
        if (currentEnElementText === undefined || currentEnElementText === "")
        {
            currentEnElementText = "";
            translatePopUpContent +='   <td></td><td><div type="elementText"></div></td>';
        }
        else
        {
            translatePopUpContent +='   <td>'+currentEnElementText+'</td>';
            let currentElementText = HHAuto_ToolTips[currentLanguage][item]?HHAuto_ToolTips[currentLanguage][item].elementText:"";
            if (currentElementText === undefined)
            {
                currentElementText = "";
            }
            if (currentElementText !== getTextForUI(item,"elementText"))
            {
                reworkedClass = " tReworkedCell";
            }
            translatePopUpContent +='   <td><div type="elementText" class="tEditableDiv'+reworkedClass+'" contenteditable>'+currentElementText+'</div></td>';
        }
        reworkedClass = "";
        let currentEnTooltip = HHAuto_ToolTips.en[item].tooltip;
        if (currentEnTooltip === undefined || currentEnTooltip === "")
        {
            currentEnTooltip = "";
            translatePopUpContent +='   <td></td><td><div type="tooltip"></div></td>';
        }
        else
        {
            translatePopUpContent +='   <td>'+currentEnTooltip+'</td>';
            let currentTooltip = HHAuto_ToolTips[currentLanguage][item]?HHAuto_ToolTips[currentLanguage][item].tooltip:"";
            if (currentTooltip === undefined)
            {
                currentTooltip = "";
            }
            if (currentTooltip !== getTextForUI(item,"tooltip"))
            {
                reworkedClass = " tReworkedCell";
            }
            translatePopUpContent +='   <td><div type="tooltip" class="tEditableDiv'+reworkedClass+'" contenteditable>'+currentTooltip+'</div></td>';
        }
        translatePopUpContent +='  </tr>';
    }
    translatePopUpContent +=' </tbody>';
    translatePopUpContent +='</table>';
    translatePopUpContent +='<div style="margin:10px"><label style="width:80px" class="myButton" id="saveTranslationAsTxt">'+getTextForUI("saveTranslation","elementText")+'</label></div>';
    fillHHPopUp("translationPopUp",getTextForUI("translate","elementText"),translatePopUpContent);
    $("#saveTranslationAsTxt").on("click",saveTranslationAsTxt);

    function saveTranslationAsTxt()
    {
        let translation = `Translated to : ${currentLanguage}\n`;
        translation += `From version : ${GM_info.version}\n`;
        let hasTranslation = false;
        for ( const item of Object.keys(HHAuto_ToolTips.en))
        {
            const currentTranslatedElementText = $(`#${HtmlIdPrefix+item} [type="elementText"]`)[0].innerHTML;
            const currentTranslatedTooltip = $(`#${HtmlIdPrefix+item} [type="tooltip"]`)[0].innerHTML;
            let currentElementText = HHAuto_ToolTips[currentLanguage][item]?HHAuto_ToolTips[currentLanguage][item].elementText:"";
            let currentTooltip = HHAuto_ToolTips[currentLanguage][item]?HHAuto_ToolTips[currentLanguage][item].tooltip:"";
            if (currentTooltip === undefined)
            {
                currentTooltip = "";
            }
            if (currentElementText === undefined)
            {
                currentElementText = "";
            }

            if (currentTranslatedElementText !== currentElementText || currentTranslatedTooltip !== currentTooltip)
            {
                const enVersion = HHAuto_ToolTips.en[item].version;
                translation += `HHAuto_ToolTips.${item} = { version: "${enVersion}"`;
                if (currentTranslatedElementText !== "" )
                {
                    translation += `, elementText: "${currentTranslatedElementText}"`;
                }
                if (currentTranslatedTooltip !== "" )
                {
                    translation += `, tooltip: "${currentTranslatedTooltip}"};\n`;
                }
                hasTranslation = true;
            }
        }
        if (hasTranslation)
        {
            const name=HtmlIdPrefix+currentLanguage+'_'+nowMs()+'.txt';
            const a = document.createElement('a');
            a.download = name;
            a.href = URL.createObjectURL(new Blob([translation], {type: 'text/plain'}));
            a.click();
        }
    }
}
