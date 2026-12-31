// stuffTeam.ts -- "Stuff Team": the popup with the scrolls the team needs, and
// the start of the run that spends them. The run itself goes over the harem
// pages (features/haremList) and the girl pages (features/girlPage).
//
// Skills only. The gear has its own block in the team popup (features/gear),
// which plans the whole team at once instead of girl by girl on the girl page.

import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { switchRow } from "../../core/switchRow";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import { getHero } from "../../game/HeroHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { readSelectedGirls } from "../../game/teamPage";
import {
    markToolAction, stuffTeamSettings, toolAction, toolMode, toolTeam, type StuffTeamSettings,
} from "../../mechanics/haremToolRun";
import { TeamData } from "../../mechanics/TeamData";
import { calculateNeededScrolls, SCROLL_RARITIES, type NeededScrolls, type ScrollRarity } from "./skillScrolls";

/** What resetting one scroll costs, in millions. */
const COST_PER_SCROLL_M = 5;

/** What the caller hands in. */
export interface TeamToolPorts {
    getText: GetText;
    getTooltip: GetText;
    popup: Pick<ScriptPopup, "open">;
    workPause: WorkPauseControl;
}

export function openStuffTeam(ports: TeamToolPorts): void {
    const teamGirls = readSelectedGirls();
    if (teamGirls.length === 0) return;

    const needed = calculateNeededScrolls(teamGirls);
    const team = new TeamData();
    team.team = teamGirls;
    team.girlIds = teamGirls.map((girl) => girl.id_girl);
    for (const label of SCROLL_RARITIES) {
        const rarity = label.toLowerCase() as ScrollRarity;
        // A rarity that needs none stays out of the stored team.
        if (needed[rarity] > 0) team[`scrolls_${rarity}`] = needed[rarity];
    }

    ports.popup.open("stuffTeamMenu", ports.getText("StuffTeam"), renderPopup(needed, ports));
    findById("stuffTeamSubmit").on("click", () => { startRun(team, ports.workPause); });
}

function renderPopup(needed: NeededScrolls, { getText, getTooltip }: TeamToolPorts): string {
    const cost = COST_PER_SCROLL_M * Object.values(needed).reduce((sum, scrolls) => sum + scrolls, 0);
    const rows = SCROLL_RARITIES.map((label) => renderRarity(label, needed, getText, getTooltip)).join("");
    return `<div style="padding:5px; display:flex;flex-direction:column;font-size:15px; max-width:550px" class="HHAutoScriptMenu">
            <div class="rowLine">
                <p>${getTooltip("StuffTeam")}</p>
            </div>
            <div class="rowLine">
                ${getText("stuffTeaEstimatedCost")}<span class="hudSC_mix_icn"></span>${cost}M
            </div>
            <hr style="border: 1px solid #ffa23e; width:100%"/>
            ${rows}
            <hr/>
            <div class="rowLine">
                <span class="hudSC_mix_icn"></span>
                <div style="padding:10px;" class="tooltipHH">
                    <span class="tooltipHHtext">${getTooltip("StuffTeamMoney")}</span>
                    <label for"moneyToKeep">${getText("StuffTeamMoney")}</label>
                    <input id="moneyToKeep" class="maxMoneyInputField" style="width:150px;height:20px" required pattern="[0-9\u202f]+" type="text" value="500000000">
                </div>
            </div>
            <hr style="border: 1px solid #ffa23e; width:100%"/>
            <div class="rowLine">
                <div style="padding:10px;width:50%" class="tooltipHH">
                    <span class="tooltipHHtext">${getTooltip("Launch")}</span>
                    <label class="myButton" id="stuffTeamSubmit" style="font-size:15px; width:100%;text-align:center">${getText("Launch")}</label>
                </div>
            </div>
            <p style="color: red;" id="stuffTeamError"></p>
        </div>`;
}

const hiddenUnless = (isShown: boolean) => isShown ? "" : 'style="display:none;"';

/** Hidden rows are drawn, too: the start reads the switch of every rarity. */
function renderRarity(label: typeof SCROLL_RARITIES[number], neededScrolls: NeededScrolls, getText: GetText, getTooltip: GetText): string {
    const rarity = label.toLowerCase() as ScrollRarity;
    const needed = neededScrolls[rarity];
    const owned = getHero().currencies[`scrolls_${rarity}`];
    const canReset = needed > owned;
    const switchId = `stuffTeamReset${label}Girls`;
    return `<div class="rowLine" ${hiddenUnless(needed > 0)}><span><span class="scrolls_${rarity}_icn" style="width: 25px;height: 25px;" title="${label} bulbs"></span>${label} bulbs:</span>
            <div ${hiddenUnless(canReset)}> ${switchRow(switchId, getText(switchId), getTooltip(switchId))} </div>
            <div ${hiddenUnless(!canReset)}>${getText("enoughBulbsOwned")}</div>
            <span>Needed: ${needed}/Owned: ${owned} <span><br/></div>`;
}

function readSettings(): StuffTeamSettings {
    const isChecked = (id: string) => findById(id).is(":checked");
    return {
        moneyToKeep: String(findById("moneyToKeep").val()),
        resetMythicGirls: isChecked("stuffTeamResetMythicGirls"),
        resetLegendaryGirls: isChecked("stuffTeamResetLegendaryGirls"),
        resetEpicGirls: isChecked("stuffTeamResetEpicGirls"),
        resetRareGirls: isChecked("stuffTeamResetRareGirls"),
        resetCommonGirls: isChecked("stuffTeamResetCommonGirls"),
    };
}

function startRun(team: TeamData, workPause: WorkPauseControl): void {
    logHHAuto("Stuff from edit team");
    const settings = readSettings();
    logHHAuto("Team settings: " + JSON.stringify(settings));

    toolTeam.write(team);
    toolAction.write("skills");
    toolMode.write("team");
    stuffTeamSettings.write(settings);
    markToolAction();
    workPause.start("team");

    if (settings.resetMythicGirls || settings.resetLegendaryGirls || settings.resetEpicGirls
        || settings.resetRareGirls || settings.resetCommonGirls) {
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDWaifu"));
    } else {
        logHHAuto("No skill to reset, going to harem.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHarem"));
    }
}
