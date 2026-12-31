// selectionLayout.ts -- how the "Team optimization" popup looks: the rubrics on
// the left, the tools for the team on the right.
//
// Level-up team stands above Stuff Team because skills unlock by grade and
// level. Unequip All is not repeated in the gear block: it stands right above,
// in the same popup.

import type { GetText } from "../../core/feature/GetText";
import { RUBRICS, type PopupRubric, type RubricGroup } from "./rubric";

// The popup is white: the light greens and yellows of the dark team
// panel are unreadable on it, so every state colour here is a dark one.
// Sizes are the former ones plus 1pt; the font is the script's own
// (IBM Plex Sans, set on the popup in HHAuto.template.js).
const STYLE = '.hhTeamSelectionPopup #HHAutoPopupGlobalContent{max-width:900px;}'
    + '#hhTeamSel{display:grid;grid-template-columns:1fr 180px;gap:10px;font-size:calc(13px + 1pt);}'
    + '#hhTeamSel .tsGroups{display:flex;flex-direction:column;gap:10px;}'
    + '#hhTeamSel .tsGroup{border-left:6px solid;padding:4px 10px;background:rgba(0,0,0,0.03);display:flex;flex-direction:column;gap:6px;}'
    + '#hhTeamSel .tsGroup-stats{border-color:#4fa3e0;}'
    + '#hhTeamSel .tsGroup-league{border-color:#e0a14f;}'
    + '#hhTeamSel .tsGroup-next{border-color:#9b7fe0;}'
    + '#hhTeamSel .tsRubric + .tsRubric{border-top:1px dashed #999;padding-top:6px;}'
    + '#hhTeamSel .tsRow{display:flex;align-items:center;gap:6px;}'
    + '#hhTeamSel .tsHead{font-weight:bold;font-size:calc(13px + 1pt);flex:1;}'
    + '#hhTeamSel .tsRow .myButton{padding:3px 10px;font-size:calc(12px + 1pt);}'
    + '#hhTeamSel .tsSub{color:#555;font-size:calc(11px + 1pt);}'
    + '#hhTeamSel .tsTraits{display:inline-block;margin:0 0 2px 1.2em;}'
    + '#hhTeamSel .tsOut{font-size:calc(12px + 1pt);line-height:1.45;}'
    + '#hhTeamSel .tsGood{color:#1b6e2a;} #hhTeamSel .tsBad{color:#b3261e;} #hhTeamSel .tsWarn{color:#9a5a00;}'
    + '#hhTeamSel .tsSide{display:flex;flex-direction:column;gap:14px;border-left:1px solid #999;padding-left:10px;}'
    + '#hhTeamSel .tsSide .myButton{display:block;text-align:center;padding:6px 4px;font-size:calc(13px + 1pt);}'
    + '#hhTeamSel .tsState{font-size:calc(11px + 1pt);color:#555;margin-top:3px;}'
    + '#hhTeamSel .tsGear{display:flex;flex-direction:column;gap:6px;border-top:1px solid #999;padding-top:8px;}'
    + '#hhTeamSel .tsGearHead{font-weight:bold;}'
    + '#hhTeamSel .myButton.tsDisabled{opacity:0.45;pointer-events:none;}'
    + '#hhTeamSel .tsInfo{display:inline-block;width:1.25em;height:1.25em;line-height:1.25em;border-radius:50%;'
    + 'background:#476e9e;color:#fff;text-align:center;font-weight:bold;font-style:italic;cursor:pointer;user-select:none;}'
    + '#hhTeamSel .tsInfoText{border-left:2px solid #476e9e;padding-left:6px;margin-top:2px;}'
    + '#hhTeamSel .tsWhy{display:flex;align-items:center;gap:6px;margin-top:6px;flex-wrap:wrap;}'
    + '#hhTeamSel .tsWhy input{flex:1;min-width:12em;font-size:calc(12px + 1pt);padding:2px 4px;}'
    + '#hhTeamSel .tsWhy .myButton{padding:3px 10px;font-size:calc(12px + 1pt);}'
    + '#hhTeamSel .tsWhyOut{font-size:calc(12px + 1pt);line-height:1.45;margin-top:4px;}';

let isStyleAdded = false;

export function addSelectionStyle(): void {
    if (isStyleAdded) return;
    isStyleAdded = true;
    GM_addStyle(STYLE);
}

export function renderSelection(getText: GetText, getTooltip: GetText): string {
    return `<div id="hhTeamSel">
            <div class="tsGroups">
                ${renderGroup("stats", getText)}${renderGroup("league", getText)}${renderGroup("next", getText)}
            </div>
            <div class="tsSide">
                <div>
                    <label class="myButton" id="hhTsUnequip">${getText("UnequipAll")}</label>
                    <div class="tsState" id="hhTsGearState"></div>
                </div>
                <div>
                    <label class="myButton" id="hhTsPrepare" title="${getTooltip("PrepareCalc")}">${getText("PrepareCalc")}</label>
                    <div class="tsState" id="hhTsPrepState"></div>
                </div>
                <div>
                    <label class="myButton" id="hhTsLevelUp" title="${getTooltip("LevelUpTeam")}">${getText("LevelUpTeam")}</label>
                    <div class="tsState" id="hhTsLevelUpState"></div>
                </div>
                <div>
                    <label class="myButton" id="hhTsStuff">${getText("StuffTeam")}</label>
                    <div class="tsState" id="hhTsSavedState"></div>
                </div>
                <div class="tsGear">
                    <div class="tsGearHead">${getText("HHTeamGear")}</div>
                    <label class="myButton" id="hhTsBestGear" title="${getTooltip("HHTeamGearBest")}">${getText("HHTeamGearBest")}</label>
                    <label class="myButton" id="hhTsPossibleGear" title="${getTooltip("HHTeamGearPossible")}">${getText("HHTeamGearPossible")}</label>
                    <label class="myButton" id="hhTsStarGear" title="${getTooltip("HHStarGear")}">${getText("HHStarGear")}</label>
                    <label class="myButton" id="hhTsLevelUpGear" title="${getTooltip("HHGirlGearLevelUp")}">${getText("HHGirlGearLevelUp")}</label>
                </div>
            </div>
        </div>`;
}

function renderGroup(group: RubricGroup, getText: GetText): string {
    const rubrics = RUBRICS.filter((rubric) => rubric.group === group).map((rubric) => renderRubric(rubric, getText));
    return `<div class="tsGroup tsGroup-${group}">${group === "league" ? renderSlowHint(getText) : ""}${rubrics.join("")}</div>`;
}

/**
 * The league rubrics simulate every candidate against every open opponent on
 * top of the game calculation -- a minute or more. The "i" folds the reason
 * open on click rather than as a tooltip: tooltips can be switched off in the
 * menu, and this one matters.
 */
function renderSlowHint(getText: GetText): string {
    return `<div class="tsSub">${getText("teamSelSlowHint")}`
        + ` <span class="tsInfo" id="hhTsSlowInfoToggle" title="${getText("teamSelSlowInfo")}">i</span></div>`
        + `<div class="tsSub tsInfoText" id="hhTsSlowInfo" style="display:none">${getText("teamSelSlowInfo")}</div>`;
}

function renderRubric({ id, titleKey }: PopupRubric, getText: GetText): string {
    return `<div class="tsRubric">
            <div class="tsRow">
                <span class="tsHead">${getText(titleKey)}</span>
                <label class="myButton tsCalc" id="hhTsCalc${id}">${getText("teamSelCalculate")}</label>
                <label class="myButton tsDisabled" id="hhTsApply${id}">${getText("teamSelApply")}</label>
            </div>
            <div class="tsOut" id="hhTsOut${id}"></div>
        </div>`;
}
