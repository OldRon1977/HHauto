// ui.ts -- the menu of the girl with its commands in the menu of the userscript
// manager, and the button beside each skill that raises it as far as it goes.

import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import { logHHAuto } from "../../core/log/log";
import { afterRandomPause } from "../../core/randomPause";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import {
    addBesideTabs, addToRaisableSkills, clickTab, findOwnSkillButtons, findSkillUpgradeButtons, readSkillId,
} from "../../game/girlPage";
import { HeroHelper } from "../../game/HeroHelper";
import { readGirlOnPage } from "../../game/pageData";
import {
    haremToolsEnabled, markToolAction, toolAction, toolGoesToEnd, toolMode, toolPaysLastGrade, type ToolAction,
} from "../../mechanics/haremToolRun";
import { afterRedraw } from "../../mechanics/afterRedraw";
import { describeGems, hasGemsToAwaken } from "./awakening";
import { startGirlRun } from "./girlRun";
import { fillAffection } from "./grades";
import { upgradeSkill, upgradeSkills } from "./skills";
import { skillButtonsEnabled } from "./state";
import { openTab } from "./tabs";

const EXPERIENCE: ToolAction = "experience";
const AFFECTION: ToolAction = "affection";
const SKILLS: ToolAction = "skills";

/** Up to LAST_LEVEL. */
const LEVEL_PATTERN = "[1-6]?[0-9]?[0-9]|7[0-4][0-9]|750";

/** Once per load of the girl's page. */
export function showMenu(getText: GetText, getTooltip: GetText, popup: ScriptPopup): void {
    const girl = readGirlOnPage();
    if (!girl) {
        logHHAuto("ERROR: Can't add menu girl: no girl on the page");
        return;
    }
    logHHAuto(`Current level : ${girl.level}, max level without gems : ${girl.level_cap}`);
    logHHAuto(describeGems(girl));
    logHHAuto(`Girl grade : ${girl.graded}/${girl.nb_grades}`);

    if (hasGemsToAwaken(girl)) {
        GM_registerMenuCommand(getText("haremGirlGiveXP"), () => { askForLevel(getText, getTooltip, popup); });
    }
    if (haremToolsEnabled.read()) addMenuButton(getText, getTooltip, popup);
}

function addMenuButton(getText: GetText, getTooltip: GetText, popup: ScriptPopup): void {
    const buttonId = "girlMenu";
    if (findById(buttonId).length > 0) return;
    const open = () => { openMenu(getText, getTooltip, popup); };

    addBesideTabs('<div style="position: absolute;left: 425px;top: 0px; font-size: small; z-index:30;" class="tooltipHH">'
        + '<span class="tooltipHHtext">' + getTooltip("girlMenu") + '</span>'
        + '<label class="myButton" id="' + buttonId + '">+</label></div>');
    GM_registerMenuCommand(getText("girlMenu"), open);
    findById(buttonId).on("click", open);
}

function openMenu(getText: GetText, getTooltip: GetText, popup: ScriptPopup): void {
    const girl = readGirlOnPage()!;
    const hasOpenGrade = girl.nb_grades > girl.graded;
    const imgPath = ConfigHelper.getHHScriptVars("baseImgPath");

    const icon = (file: string) => '<img class="iconImg" src="' + imgPath + '/design/' + file + '">';
    const button = (textId: string, isEnabled = true) => '<div style="padding:10px"><div class="tooltipHH">'
        + '<span class="tooltipHHtext">' + getTooltip(textId) + '</span>'
        + '<label style="font-size: initial;" class="myButton" ' + (isEnabled ? '' : 'disabled="disabled"')
        + ' id="' + textId + 'Button">' + getText(textId) + '</label></div></div>';
    const box = (titleId: string, image: string, buttons: string) => '<div class="optionsBoxWithTitle">'
        + '<div class="optionsBoxTitle">' + image + '<span class="optionsBoxTitle">' + getText(titleId) + '</span></div>'
        + '<div class="optionsBox">' + buttons + '</div></div>';
    const onClick = (textId: string, run: () => void) => {
        findById(textId + "Button").on("click", () => {
            popup.close();
            run();
        });
    };

    popup.open("GirlMenu", getText("girlMenu"), '<div style="padding:50px; display:flex;flex-direction:column">'
        + box("experience", icon("ic_books_gray.svg"), button("haremGirlGiveXP"))
        + box("affection", icon("ic_gifts_gray.svg"),
            button("haremGirlGiveMaxGifts", hasOpenGrade) + button("haremGirlUpgradeMax", hasOpenGrade))
        + box("skills", "", button("haremGirlMaxSkill"))
        + '</div>');

    onClick("haremGirlGiveXP", () => {
        clickTab(EXPERIENCE);
        askForLevel(getText, getTooltip, popup);
    });
    if (hasOpenGrade) {
        onClick("haremGirlGiveMaxGifts", () => { startGiftRun(false); });
        onClick("haremGirlUpgradeMax", () => { startGiftRun(true); });
    }
    onClick("haremGirlMaxSkill", () => { void openTab(SKILLS).then(() => upgradeSkills()); });
}

function startGiftRun(paysLastGrade: boolean): void {
    toolAction.write(AFFECTION);
    toolMode.write("girl");
    toolGoesToEnd.write(true);
    markToolAction();
    if (paysLastGrade) toolPaysLastGrade.write(true);
    afterRandomPause(() => { void fillAffection(); }, 500, 800);
}

/** Asks up to which level the girl gets books. */
function askForLevel(getText: GetText, getTooltip: GetText, popup: ScriptPopup): void {
    const girl = readGirlOnPage()!;
    const inputId = "menuExpLevel";
    const buttonId = "menuExpButton";

    popup.open("menuExp", getText("menuExp"),
        '<div style="width:600px;justify-content: space-between;align-items: flex-start;"class="HHMenuRow">'
        + '<div id="menuExp-moveLeft"></div>'
        + '<div style="padding:10px; display:flex;flex-direction:column;">'
        + '<p style="min-height:10vh;" id="menuExpText">' + girl.name + ' ' + girl.Xp.cur + 'xp, level ' + girl.level
        + '<br>' + getText("menuExpInfo") + '<br></p>'
        + '<div class="HHMenuRow"><p>' + getText("menuExpLevel") + '</p>'
        + '<div style="padding:10px;" class="tooltipHH"><span class="tooltipHHtext">' + getTooltip("menuExpLevel") + '</span>'
        + '<input id="' + inputId + '" style="width:50px;height:20px" required pattern="' + LEVEL_PATTERN + '" type="text" value="'
        + HeroHelper.getLevel() + '"></div></div>'
        + '<div style="padding:10px;justify-content:center" class="HHMenuRow"><div id="menuExpHide">'
        + '<div class="tooltipHH"><span class="tooltipHHtext">' + getTooltip("menuExpButton") + '</span>'
        + '<label style="width:80px" class="myButton" id="' + buttonId + '">' + getText("menuExpButton") + '</label></div>'
        + '</div></div></div>'
        + '<div id="menuExp-moveRight"></div></div>');

    const input = findById(inputId);
    const giveBooks = () => {
        popup.close();
        void startGirlRun(EXPERIENCE, Number(input.val()), getText);
    };
    findById(buttonId).on("click", giveBooks);
    const onKeyUp = (event: KeyboardEvent) => {
        if (event.key !== "Enter") return;
        document.removeEventListener("keyup", onKeyUp);
        // Closing hides the popup, another content takes the input off the page.
        if (popup.isOpen() && input[0].isConnected) giveBooks();
    };
    document.addEventListener("keyup", onKeyUp);
}

/** On every tick on the girl's page; the game draws the skills anew after an upgrade. */
export function showSkillButtons(getText: GetText, getTooltip: GetText): void {
    if (!skillButtonsEnabled.read() || findOwnSkillButtons().length > 0) return;
    const showAgain = () => showSkillButtons(getText, getTooltip);

    addToRaisableSkills('<div class="tooltipHH">'
        + '<span class="tooltipHHtext">' + getTooltip('haremGirlUpSkill') + '</span>'
        + '<label style="font-size: initial;" class="myButton hhsingleskill">' + getText('haremGirlUpSkill')
        + '</label></div>');

    findOwnSkillButtons().on("click", async (event) => {
        await upgradeSkill(String(readSkillId(event.currentTarget)));
        afterRedraw(showAgain, 200);
    });
    findSkillUpgradeButtons().on("click", () => {
        afterRedraw(showAgain, 500);
    });
}
