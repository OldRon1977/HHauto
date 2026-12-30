// unequipAndUnskill.ts -- "Unequip & Unskill": takes every girl's gear off and
// resets every girl's skills. Gear and bulbs held by girls outside the team are
// free afterwards and move to the new team (Best gear, Stuff Team).
//
// Optional: the team calculation scores every girl without the gear and skills
// she holds today (baseStats.ts, skillModel.ts).
//
// A reset costs money, never kobans.

import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { randomPause } from "../../core/randomPause";
import { holdAutoLoop, releaseAutoLoopHold } from "../../core/scheduler/autoLoopHold";
import { findById } from "../../game/elementById";
import { resetGirlSkills } from "../../game/girlSkills";
import { HeroHelper } from "../../game/HeroHelper";
import { safeReload } from "../../game/PageNavigationService";
import { readAvailableGirls } from "../../game/teamPage";
import { prepareSummary, RESET_COST_PER_POINT, type PrepareSummary } from "./skillModel";
import type { TeamToolPorts } from "./stuffTeam";
import { takeOffAllGear } from "./unequipAll";

/** What the caller hands in. */
export interface UnequipAndUnskillPorts extends Pick<TeamToolPorts, "getText" | "getTooltip" | "popup"> {
    /** The player presses "Back". */
    onBack: () => void;
}

export function openUnequipAndUnskill(ports: UnequipAndUnskillPorts): void {
    const summary = prepareSummary(readAvailableGirls() ?? []);
    ports.popup.open("prepareCalcMenu", ports.getText("PrepareCalc"), renderPopup(summary, ports));
    findById("prepareCalcBack").on("click", () => { ports.onBack(); });
    findById("prepareCalcSubmit").on("click", () => {
        const moneyToKeep = readMoneyToKeep();
        lockButtons();
        void run(summary.skilled, moneyToKeep, ports.getText);
    });
}

function renderPopup(summary: PrepareSummary, { getText, getTooltip }: UnequipAndUnskillPorts): string {
    const cost = summary.points * RESET_COST_PER_POINT;
    const state = getText("prepareCalcState")
        .replace("{gear}", String(summary.withGear))
        .replace("{skills}", String(summary.withSkills));
    return `<div style="padding:5px; display:flex;flex-direction:column;gap:6px;font-size:15px; max-width:560px" class="HHAutoScriptMenu">
            <div class="rowLine"><p id="prepareCalcWarning" style="color: red; font-weight: bold; border: 2px solid red; padding: 6px;">${getText("prepareCalcWarning")}</p></div>
            <div class="rowLine"><p>${getText("prepareCalcExplain")}</p></div>
            <div class="rowLine"><p>${getText("prepareCalcBenefit")}</p></div>
            <hr style="border: 1px solid #ffa23e; width:100%"/>
            <div class="rowLine">${state}</div>
            <div class="rowLine">${getText("stuffTeaEstimatedCost")}<span class="hudSC_mix_icn"></span>${Math.round(cost / 1000000)}M</div>
            <div class="rowLine">
                <span class="hudSC_mix_icn"></span>
                <div style="padding:10px;" class="tooltipHH">
                    <span class="tooltipHHtext">${getTooltip("StuffTeamMoney")}</span>
                    <label for="prepareCalcMoneyToKeep">${getText("StuffTeamMoney")}</label>
                    <input id="prepareCalcMoneyToKeep" class="maxMoneyInputField" style="width:150px;height:20px" required pattern="[0-9 ]+" type="text" value="500000000">
                </div>
            </div>
            <hr style="border: 1px solid #ffa23e; width:100%"/>
            <div class="rowLine">
                <div style="padding:10px;width:50%"><label class="myButton" id="prepareCalcBack" style="font-size:15px; width:100%;text-align:center">${getText("prepareCalcBack")}</label></div>
                <div style="padding:10px;width:50%"><label class="myButton" id="prepareCalcSubmit" style="font-size:15px; width:100%;text-align:center">${getText("Launch")}</label></div>
            </div>
            <p id="prepareCalcProgress"></p>
        </div>`;
}

/** 0 for an empty field and for anything that is not a number. */
function readMoneyToKeep(): number {
    return Number(String(findById("prepareCalcMoneyToKeep").val() || "0").replace(/\s/g, "")) || 0;
}

function lockButtons(): void {
    for (const id of ["prepareCalcSubmit", "prepareCalcBack"]) {
        findById(id).attr("disabled", "disabled").css("pointer-events", "none").css("opacity", "0.45");
    }
}

const showProgress = (text: string) => { findById("prepareCalcProgress").html(text); };

/** Girls whose reset would take the money below the limit keep their skills. */
async function run(skilled: PrepareSummary["skilled"], moneyToKeep: number, getText: GetText): Promise<void> {
    holdAutoLoop("prepare for calculation");
    logHHAuto(`Prepare for calculation: ${skilled.length} girls with skills, money to keep ${moneyToKeep}`);
    showProgress(getText("prepareCalcUnequip"));
    const isGearOff = await takeOffAllGear();
    if (!isGearOff) logHHAuto("Prepare for calculation: the gear is not off, no skills are reset.");

    let money = Number(HeroHelper.getMoney()) || 0;
    let resetCount = 0;
    let keptCount = 0;
    for (const girl of isGearOff ? skilled : []) {
        const cost = girl.points * RESET_COST_PER_POINT;
        if (money - cost < moneyToKeep) {
            keptCount++;
            continue;
        }
        showProgress(getText("prepareCalcResetting")
            .replace("{done}", String(resetCount)).replace("{total}", String(skilled.length)));
        if (!await resetGirlSkills(girl.id)) {
            logHHAuto(`Prepare for calculation: girl ${girl.id} was not reset, stopping.`);
            break;
        }
        money -= cost;
        resetCount++;
        await randomPause(250, 500);
    }
    logHHAuto(`Prepare for calculation: ${resetCount} girls reset, ${keptCount} kept for the money limit.`);
    showProgress(getText("prepareCalcDone")
        .replace("{done}", String(resetCount)).replace("{kept}", String(keptCount)));
    releaseAutoLoopHold();
    safeReload(randomInterval(1500, 2500));
}
