// ui.ts -- the link to the girl's page, the menu of the list runs and their
// commands in the menu of the userscript manager.

import { callItOnce } from "../../core/callItOnce";
import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import {
    findGirlListSide, findGirlPanelMiddle, isOpenedGirlOwned, readOpenedGirlId,
} from "../../game/haremPage";
import type { ToolAction } from "../../mechanics/haremToolRun";
import type { RunOptions } from "./state";

export type StartRun = (action: ToolAction, options?: RunOptions) => void;

/** The buttons of the menu; each label has the id of its text plus "Button". */
const RUN_BUTTONS: [textId: string, action: ToolAction, options: RunOptions][] = [
    ["haremGiveXP", "experience", {}],
    ["haremGiveMaxXP", "experience", { goesToEnd: true }],
    ["haremGiveGifts", "affection", {}],
    ["haremGiveMaxGifts", "affection", { goesToEnd: true }],
    ["haremUpgradeMax", "affection", { goesToEnd: true, paysLastGrade: true }],
    ["haremGiveSkill", "skills", { goesToEnd: true, paysLastGrade: true }],
];

// Per page load; a reload starts this file anew.
let areFillCommandsAdded = false;
let isGirlPageCommandAdded = false;
let isRunMenuCommandAdded = false;

const addGirlPageStyleOnce = callItOnce(() => {
    GM_addStyle('.goToGirlPage {position: relative; bottom: 12px; left: 250px; font-size: small; width: fit-content; z-index:30;}');
});

/** Once per page load. */
export function addFillCommands(getText: GetText, startRun: StartRun): void {
    if (areFillCommandsAdded) return;
    areFillCommandsAdded = true;
    GM_registerMenuCommand(getText("haremGiveXP"), () => { startRun("experience"); });
    GM_registerMenuCommand(getText("haremGiveGifts"), () => { startRun("affection"); });
}

export function addGirlPageLink(getText: GetText, getTooltip: GetText, onClick: () => void): void {
    const linkId = 'goToGirlPage';
    if (findById(linkId).length > 0) return;

    const openedGirl = readOpenedGirlId() || '';
    const girlOwned = isOpenedGirlOwned();

    addGirlPageStyleOnce();

    // A link, so that the page can be opened in a new tab.
    findGirlPanelMiddle().append('<div class="tooltipHH goToGirlPage"><span class="tooltipHHtext">' + getTooltip("goToGirlPage")
        + '</span><a href="/girl/' + openedGirl + '?resource=experience" class="myButton" id="' + linkId + '">'
        + getText("goToGirlPage") + '</a></div>');

    if (!girlOwned) {
        findById(linkId).hide();
    } else if (!isGirlPageCommandAdded) {
        isGirlPageCommandAdded = true;
        GM_registerMenuCommand(getText('goToGirlPage'), onClick);
    }
}

export function addRunMenu(getText: GetText, getTooltip: GetText, popup: ScriptPopup, startRun: StartRun): void {
    const menuButtonId = 'girlListMenu';
    if (findById(menuButtonId).length > 0) return;

    const runButton = (textId: string) => '<div style="padding:10px"><div class="tooltipHH">'
        + '<span class="tooltipHHtext">' + getTooltip(textId) + '</span>'
        + '<label style="font-size: initial;" class="myButton"  id="' + textId + 'Button">' + getText(textId)
        + '</label></div></div>';

    const openMenu = () => {
        const imgPath = ConfigHelper.getHHScriptVars("baseImgPath");
        const icon = (file: string) => '<img class="iconImg" src="' + imgPath + '/design/' + file + '">';
        const box = (title: string, textIds: string[]) => '<div class="optionsBoxWithTitle">'
            + '<div class="optionsBoxTitle">' + title + '</div>'
            + '<div class="optionsBox">' + textIds.map(runButton).join('') + '</div>'
            + '</div>';
        const titleText = (textId: string) => '<span class="optionsBoxTitle">' + getText(textId) + '</span>';

        popup.open("GirlListMenu", getText("girlListMenu"),
            '<div style="padding:50px; display:flex;flex-direction:column;width:400px">'
            + box(icon('ic_books_gray.svg') + titleText("experience"), ["haremGiveXP", "haremGiveMaxXP"])
            + box(icon('ic_gifts_gray.svg') + titleText("affection"), ["haremGiveGifts", "haremGiveMaxGifts", "haremUpgradeMax"])
            + box(titleText("skills"), ["haremGiveSkill"])
            + '</div>');

        for (const [textId, action, options] of RUN_BUTTONS) {
            findById(textId + 'Button').on("click", () => { startRun(action, options); });
        }
    };

    findGirlListSide().append('<div style="position: absolute;left: 250px;top: 35px; font-size: small; z-index:30;" class="tooltipHH">'
        + '<span class="tooltipHHtext">' + getTooltip("girlListMenu") + '</span>'
        + '<label class="myButton" id="' + menuButtonId + '">+</label></div>');

    if (!isRunMenuCommandAdded) {
        isRunMenuCommandAdded = true;
        GM_registerMenuCommand(getText('girlListMenu'), openMenu);
    }
    findById(menuButtonId).on("click", openMenu);
}
