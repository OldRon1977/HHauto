// whyNotText.ts -- the name field of "Why not ...?" under a result, and the
// answer (whyNot.ts).

import { escapeHtml } from "../../core/escapeHtml";
import type { GetText } from "../../core/feature/GetText";
import { renderBreakdown } from "./breakdownText";
import type { RubricResult } from "./calculateRubric";
import { sumCaracs } from "./girlRating";
import { getGirlName, type GirlData } from "./teamGirl";
import { findBestRow, type WhyNotAnswer, type WhyNotRow } from "./whyNot";

/** Suggests the girls the rubric weighs and did not take. */
export function renderWhyNotField(rubricId: string, { girls, eligible, best }: RubricResult, getText: GetText): string {
    const outsiders = girls.filter(({ id_girl }) => eligible.has(id_girl) && !best.ids.includes(id_girl));
    const names = [...new Set(outsiders.map(({ name }) => name))].sort((a, b) => a.localeCompare(b));
    return `<div class="tsWhy">
                <input type="text" id="hhTsWhyIn${rubricId}" list="hhTsWhyList${rubricId}" placeholder="${escapeHtml(getText("teamSelWhyPlaceholder"))}">
                <datalist id="hhTsWhyList${rubricId}">${names.map((name) => `<option value="${escapeHtml(name)}"></option>`).join("")}</datalist>
                <label class="myButton" id="hhTsWhyGo${rubricId}">${getText("teamSelWhyButton")}</label>
            </div>
            <div class="tsWhyOut" id="hhTsWhyOut${rubricId}"></div>`;
}

export function renderWhyNotAnswer(answer: WhyNotAnswer, girls: GirlData[], getText: GetText): string {
    switch (answer.kind) {
        case "unknownName":
            return `<span class="tsWarn">${getText("teamSelWhyUnknown").replace("{name}", escapeHtml(answer.name))}</span>`;
        case "notWeighed":
            return `<span class="tsWarn">${getText("teamSelWhyRarity").replace("{name}", answer.girl.name)}</span>`;
        case "inTeam":
            return getText("teamSelWhyInTeam").replace("{name}", answer.girl.name);
        case "compared": {
            const { girl, rows, canLead } = answer;
            const best = findBestRow(rows);
            const lines = rows.map((row) => {
                const line = renderRow(row, girls, getText);
                return row === best ? `<b>${line}</b>` : line;
            });
            const leaderNote = canLead ? "" : `<div class="tsSub">${getText("teamSelWhyNoLeader")}</div>`;
            return `<div>${renderHead(girl, getText)}</div>${lines.join("<br/>")}${leaderNote}`;
        }
    }
}

function renderHead(girl: GirlData, getText: GetText): string {
    return getText("teamSelWhyHead")
        .replace("{name}", girl.name).replace("{element}", girl.element).replace("{rarity}", girl.rarity)
        .replace("{stats}", Math.round(sumCaracs(girl)).toLocaleString());
}

function renderRow({ replacedId, breakdown, points }: WhyNotRow, girls: GirlData[], getText: GetText): string {
    const change = renderBreakdown("teamSelWhyRow", breakdown, getText).replace("{girl}", getGirlName(girls, replacedId));
    if (points === null) return change;
    const pointsText = `${points >= 0 ? "+" : ""}${points.toFixed(1)}`;
    return `${change} &middot; ${getText("teamSelWhyPoints").replace("{points}", pointsText)}`;
}
