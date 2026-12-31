// orbPopup.ts -- the button on the page, the popup where the player chooses the
// orbs to spend, and the one with the progress of the run.

import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import { switchRow } from "../../core/switchRow";
import { findById } from "../../game/elementById";
import {
    countGirlsToWin, describePullsOfOrb, findPachinkoSection, readOrbNames, readOrbsLeftText, readPachinkoName,
} from "../../game/pachinkoPage";

/** What the caller hands in to show a popup. */
export interface PopupTools {
    getText: GetText;
    getTooltip: GetText;
    popup: ScriptPopup;
}

export interface OrbChoice {
    orbName: string;
    /** The kind of pull as the popup names it. */
    label: string;
    /** NaN when the field holds no number. */
    orbsToSpend: number;
    goesOnWithoutGirls: boolean;
    stopsAtFirstGirl: boolean;
}

/** Only marks the field: whether the number can be spent is checked at the start of the run. */
const NUMBER_PATTERN = "[1-4]?[0-9]?[0-9]";

const isChecked = (id: string): boolean => findById(id).is(":checked");
const readChosenOrb = (): string => String(findById("PachinkoSelector").val());

/** The button on the page, and the same in the menu of the userscript manager. */
export function addStartButton({ getText, getTooltip }: PopupTools, onClick: () => void): void {
    if (findById("PachinkoButton").length > 0) return;
    findPachinkoSection().prepend('<div style="position: absolute;left: 52%;top: 100px;width:60px;z-index:10" class="tooltipHH">'
        + `<span class="tooltipHHtext">${getTooltip("PachinkoButton")}</span>`
        + `<label style="font-size:small" class="myButton" id="PachinkoButton">${getText("PachinkoButton")}</label></div>`);
    findById("PachinkoButton").on("click", onClick);
    GM_registerMenuCommand(getText("PachinkoButton"), onClick);
}

/** orbsSpent is the result of the run that has just ended, if there was one. */
export function showChoice({ getText, getTooltip, popup }: PopupTools, onLaunch: () => void, orbsSpent?: number): void {
    const hint = (id: string) => `<span class="tooltipHHtext">${getTooltip(id)}</span>`;
    const switchFor = (id: string) => switchRow(id, getText(id), getTooltip(id));
    popup.open("PachinkoMenu", getText("PachinkoButton"),
        '<div style="padding:50px; display:flex;flex-direction:column;font-size:15px;" class="HHAutoScriptMenu">'
        + '<div style="display:flex;flex-direction:row">'
        + `<div style="padding:10px" class="tooltipHH">${hint("PachinkoSelector")}<select id="PachinkoSelector"></select></div>`
        + `<div style="padding:10px" class="tooltipHH">${hint("PachinkoLeft")}<span id="PachinkoLeft"></span></div>`
        + '</div>'
        + '<div class="rowLine"><p id="girls_to_win"></p></div>'
        + '<div class="rowLine">'
        + switchFor("PachinkoFillOrbs")
        + switchFor("PachinkoByPassNoGirls")
        + switchFor("PachinkoStopFirstGirl")
        + '</div>'
        + '<div class="rowLine">'
        + `<div style="padding:10px;" class="tooltipHH">${hint("PachinkoXTimes")}<input id="PachinkoXTimes" style="width:50px;height:20px" required pattern="${NUMBER_PATTERN}" type="text" value="1"></div>`
        + '</div>'
        + '<div class="rowLine">'
        + `<div style="padding:10px;width:50%" class="tooltipHH">${hint("Launch")}<label class="myButton" id="PachinkoPlayX" style="font-size:15px; width:100%;text-align:center">${getText("Launch")}</label></div>`
        + '</div>'
        + '<p style="color: red;" id="PachinkoError"></p>'
        + `<p id="PachinkoOrbsSpent">${orbsSpent === undefined ? "" : `${getText("PachinkoOrbsSpent")} ${orbsSpent}`}</p>`
        + '</div>');

    const orbNames = readOrbNames();
    const pachinkoName = readPachinkoName();
    const options = orbNames.map((orbName) => new Option(`${pachinkoName} x${describePullsOfOrb(orbName)}`, orbName));
    if (options.length === 0) options.push(new Option(getText("PachinkoSelectorNoButtons"), "0"));
    findById("PachinkoSelector").append(options);

    const describeLeft = (count: string) => count + getText("PachinkoOrbsLeft");
    const fillIn = (count: string | undefined) =>
        findById("PachinkoXTimes").val(isChecked("PachinkoFillOrbs") && count !== undefined ? count : "1");

    const firstCount = orbNames.length > 0 ? readOrbsLeftText(orbNames[0]) : undefined;
    if (firstCount !== undefined) findById("PachinkoLeft").text(describeLeft(firstCount));

    const girlsToWin = countGirlsToWin();
    findById("girls_to_win").text(girlsToWin + " girls to win"); // TODO translate
    findById("PachinkoStopFirstGirl").closest(".labelAndButton").toggle(girlsToWin > 0);

    findById("PachinkoSelector").on("change", () => {
        if (orbNames.length === 0) {
            findById("PachinkoLeft").text("");
            return;
        }
        const count = readOrbsLeftText(readChosenOrb());
        findById("PachinkoLeft").text(count === undefined ? "0" : describeLeft(count));
        fillIn(count);
    });
    findById("PachinkoFillOrbs").on("change", () => { fillIn(readOrbsLeftText(readChosenOrb())); });
    findById("PachinkoPlayX").on("click", onLaunch);
}

/** What the player has chosen in the open popup. */
export function readChoice(): OrbChoice {
    return {
        orbName: readChosenOrb(),
        label: findById("PachinkoSelector").find("option:selected").text(),
        orbsToSpend: Number(findById("PachinkoXTimes").val()),
        goesOnWithoutGirls: isChecked("PachinkoByPassNoGirls"),
        stopsAtFirstGirl: isChecked("PachinkoStopFirstGirl"),
    };
}

export function showError(text: string): void {
    findById("PachinkoError").text(text);
}

export function showProgress({ getText, popup }: PopupTools, { label, orbsToSpend }: OrbChoice, onCancel: () => void): void {
    popup.open("PachinkoPlay", getText("PachinkoButton"),
        '<div style="padding:20px 50px; display:flex;flex-direction:column">'
        + `<p>${label} : </p>`
        + `<p id="PachinkoPlayedTimes" style="padding:0 10px">0/${orbsToSpend}</p>`
        + `<label style="width:80px" class="myButton" id="PachinkoPlayCancel">${getText("OptionCancel")}</label>`
        + '</div>');
    findById("PachinkoPlayCancel").on("click", onCancel);
}

export function updateProgress(orbsSpent: number, orbsToSpend: number): void {
    findById("PachinkoPlayedTimes").text(`${orbsSpent}/${orbsToSpend}`);
}
