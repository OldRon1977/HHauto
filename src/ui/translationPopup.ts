// translationPopup.ts -- players translate the texts of the script on the game
// page and save them as a text file to send in.
import { nowMs } from "../core/clock";
import { getLanguageCode } from "../game/language";
import { downloadFile } from "./downloadFile";
import { fillHHPopUp } from "./HHPopup";
import { HHAuto_ToolTips } from "./i18n/empty";
import type { ToolTipEntry } from "./i18n/empty";
import { getTextForUI } from "./i18n/getTextForUI";

type TextType = "elementText" | "tooltip";

const ROW_ID_PREFIX = "HH_TranslateTo_";

export function showTranslationPopup(): void {
    GM_addStyle('.tItems {border-collapse: collapse;text-align:center;vertical-align:middle;} '
                +'.tItems td,th {border: 1px solid #1B4F72;} '
                +'.tItemsColGroup {border: 3px solid #1B4F72;} '
                +'.tItemsTh1 {background-color: #2874A6;color: #fff;} '
                +'.tItemsTh2 {width: 25%;background-color: #3498DB;color: #fff;} '
                +'.tItemsTBody tr:nth-child(odd) {background-color: #85C1E9;} '
                +'.tItemsTBody tr:nth-child(even) {background-color: #D6EAF8;} '
                +'.tReworkedCell {background-color: gray} '
                +'.tEditableDiv:Empty {background-color:blue}');
    const language = getLanguageCode();
    fillHHPopUp("translationPopUp", getTextForUI("translate", "elementText"), buildContent(language));
    $("#saveTranslationAsTxt").on("click", () => saveTranslation(language));
}

function buildContent(language: string): string {
    let content = '<div">'+getTextForUI("saveTranslationText","elementText")+'</div>'
    +'<table class="tItems">'
    +' <colgroup class="tItemsColGroup">'
    +'  <col class="tItemsColRarity" span="2">'
    +' </colgroup>'
    +' <colgroup class="tItemsColGroup">'
    +'  <col class="tItemsColRarity" span="2">'
    +' </colgroup>'
    +' <thead class="tItemsTHead">'
    +'  <tr>'
    +'   <th class="tItemsTh1" colspan="2">Text</th>'
    +'   <th class="tItemsTh1" colspan="2">Tooltip</th>'
    +'  </tr>'
    +'  <tr>'
    +'   <th class="tItemsTh2">English</th>'
    +'   <th class="tItemsTh2">'+$('html')[0].lang+'</th>'
    +'   <th class="tItemsTh2">English</th>'
    +'   <th class="tItemsTh2">'+$('html')[0].lang+'</th>'
    +'  </tr>'
    +' </thead>'
    +' <tbody class="tItemsTBody">';

    for (const item of Object.keys(HHAuto_ToolTips.en)) {
        content += '  <tr id="'+ROW_ID_PREFIX+item+'">'
            + buildCells(language, item, "elementText")
            + buildCells(language, item, "tooltip")
            + '  </tr>';
    }
    content += ' </tbody>';
    content += '</table>';
    content += '<div style="margin:10px"><label style="width:80px" class="myButton" id="saveTranslationAsTxt">'+getTextForUI("saveTranslation","elementText")+'</label></div>';
    return content;
}

/** The English cell and the editable cell of one text. */
function buildCells(language: string, item: string, type: TextType): string {
    const english = HHAuto_ToolTips.en[item][type];
    if (english === undefined || english === "") {
        return '   <td></td><td><div type="'+type+'"></div></td>';
    }
    const stored = readStoredText(language, item, type);
    const reworkedClass = stored !== getTextForUI(item, type) ? " tReworkedCell" : "";
    return '   <td>'+english+'</td>'
        + '   <td><div type="'+type+'" class="tEditableDiv'+reworkedClass+'" contenteditable>'+stored+'</div></td>';
}

/** The text of the language's own table, or "" when it has none. Japanese has no table at all. */
function readStoredText(language: string, item: string, type: TextType): string {
    const table: Record<string, ToolTipEntry | undefined> = HHAuto_ToolTips[language] ?? {};
    return table[item]?.[type] ?? "";
}

/** Offers the changed texts as a download, if there are any. */
function saveTranslation(language: string): void {
    let translation = `Translated to : ${language}\n`;
    translation += `From version : ${GM_info.script.version}\n`;
    let hasTranslation = false;
    for (const item of Object.keys(HHAuto_ToolTips.en)) {
        const elementText = $(`#${ROW_ID_PREFIX+item} [type="elementText"]`)[0].innerHTML;
        const tooltip = $(`#${ROW_ID_PREFIX+item} [type="tooltip"]`)[0].innerHTML;

        if (elementText !== readStoredText(language, item, "elementText")
            || tooltip !== readStoredText(language, item, "tooltip")) {
            translation += `HHAuto_ToolTips.${item} = { version: "${HHAuto_ToolTips.en[item].version}"`;
            if (elementText !== "") {
                translation += `, elementText: "${elementText}"`;
            }
            if (tooltip !== "") {
                translation += `, tooltip: "${tooltip}"`;
            }
            translation += `};\n`;
            hasTranslation = true;
        }
    }
    if (hasTranslation) {
        downloadFile(`${ROW_ID_PREFIX}${language}_${nowMs()}.txt`, translation, "text/plain");
    }
}
