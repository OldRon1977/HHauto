// teamGearPreview.ts -- "Best gear" and "Possibly best gear" on the team page:
// reads the girl inventory, shows who would wear what, and puts it on when the
// player presses Equip. Who gets which item is in mechanics/teamGearPlan.ts,
// because the team selection asks for the same plan.

import { escapeHtml } from "../../core/escapeHtml";
import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { withAutoLoopHeld } from "../../core/scheduler/withAutoLoopHeld";
import { findById } from "../../game/elementById";
import { fetchGirlInventory } from "../../game/girlArmor";
import type { GirlGearItem } from "../../game/girlArmor";
import { countChanges, planTeamGear } from "../../mechanics/teamGearPlan";
import type { GirlPlan, SlotPlan, TeamGearGirl, TeamGearMode } from "../../mechanics/teamGearPlan";
import { describeGirlItem } from "./describe";
import { SLOT_LABEL_IDS } from "./labels";
import { runAlone } from "./runAlone";
import { equipTeamPlan } from "./teamGearRun";

const STATUS_ID = 'HHTeamGearStatus';
const STATUS_HTML = `<p id="${STATUS_ID}"></p>`;

function showStatus(text: string): void {
    findById(STATUS_ID).text(text);
}

let hasStyles = false;

function showPopup(popup: Pick<ScriptPopup, "open">, title: string, html: string): void {
    if (!hasStyles) {
        hasStyles = true;
        // The popup sits on white, so everything in here is dark on light.
        GM_addStyle('#HHTeamGear{color:#000;padding:10px;max-width:900px;font-size:13px;}'
            + '#HHTeamGear table{width:100%;border-collapse:collapse;font-size:12px;}'
            + '#HHTeamGear th,#HHTeamGear td{padding:2px 6px;text-align:left;color:#000;'
            + 'border-bottom:1px solid rgba(0,0,0,0.15);}'
            + '#HHTeamGear td.num,#HHTeamGear th.num{text-align:right;font-variant-numeric:tabular-nums;}'
            + '#HHTeamGear tr.tgGirl td{font-weight:bold;background:rgba(0,0,0,0.06);}'
            + '#HHTeamGear tr.tgChange td{background:rgba(27,110,42,0.08);}'
            + '#HHTeamGear .tgFrom{color:#555;font-weight:normal;}'
            + '#HHTeamGear .tgDisabled{opacity:0.45;pointer-events:none;}');
    }
    popup.open('HHTeamGearPopup', title, `<div id="HHTeamGear">${html}</div>`);
}

/** Every girl item not worn by anyone, with the progress in the status line;
 *  null when it cannot be read. */
function readGirlInventory(idGirl: number, getText: GetText): Promise<GirlGearItem[] | null> {
    return fetchGirlInventory(idGirl, (slot, count) => showStatus(`${getText(SLOT_LABEL_IDS[slot])}: ${count}`));
}

function formatScore(score: SlotPlan['currentScore']): string {
    return score ? `${Math.round(score.caracSum)} &middot; ${score.resonanceMatches}` : '';
}

function slotRowHtml({ slot, current, chosen, change, source, currentScore, chosenScore }: SlotPlan,
    names: Map<number, string>, label: GetText): string {
    const now = current ? escapeHtml(describeGirlItem(current)) : '&ndash;';
    let next = '=';
    if (change) {
        const from = source?.kind === 'worn' ? ` <span class="tgFrom">(${escapeHtml(names.get(source.fromGirl) ?? '')})</span>` : '';
        next = chosen ? `<b>${escapeHtml(describeGirlItem(chosen))}</b>${from}` : '<b>&ndash;</b>';
    }
    return `<tr${change ? ' class="tgChange"' : ''}><td>${slot} ${label(SLOT_LABEL_IDS[slot])}</td>`
        + `<td>${now}</td><td class="num">${formatScore(currentScore)}</td>`
        + `<td>${next}</td><td class="num">${change ? formatScore(chosenScore) : ''}</td></tr>`;
}

/** The texts of a preview: the popup title and the line above the plan. */
export interface PreviewKeys {
    title: string;
    intro: string;
}

function defaultKeys(mode: TeamGearMode): PreviewKeys {
    return mode === 'possible'
        ? { title: 'HHTeamGearPossible', intro: 'HHTeamGearIntroPossible' }
        : { title: 'HHTeamGearBest', intro: 'HHTeamGearIntroBest' };
}

function planHtml(introId: string, plan: GirlPlan[], names: Map<number, string>, label: GetText): string {
    const rows = plan.map(({ position, name, slots }) =>
        `<tr class="tgGirl"><td colspan="5">${position + 1}. ${escapeHtml(name)}</td></tr>`
        + slots.map((slot) => slotRowHtml(slot, names, label)).join('')).join('');
    const changeCount = countChanges(plan);
    const button = changeCount === 0
        ? `<p>${label('HHTeamGearNoChange')}</p>`
        : `<label class="myButton" id="HHTeamGearApply" style="font-size:14px;width:100%;text-align:center;">`
            + `${label('HHTeamGearApply')} (${changeCount})</label>`;
    return `
            <p>${label(introId)}</p>
            <table>
                <tr><th>${label('HHGearColSlot')}</th><th>${label('HHTeamGearColNow')}</th><th class="num">${label('HHTeamGearColScore')}</th>`
        + `<th>${label('HHTeamGearColNew')}</th><th class="num">${label('HHTeamGearColScore')}</th></tr>
                ${rows}
            </table>
            ${STATUS_HTML}
            ${button}`;
}

function logPlan(mode: TeamGearMode, plan: GirlPlan[], inventory: GirlGearItem[], others: TeamGearGirl[]): void {
    const wornOutside = others.reduce((count, { armor }) => count + (armor?.length ?? 0), 0);
    logHHAuto(`Team gear [${mode}]: ${inventory.length} item(s) in the inventory, ${wornOutside} worn by girls outside the team,`
        + ` ${countChanges(plan)} change(s) for ${plan.length} girl(s).`);
    for (const { position, name, slots } of plan) {
        for (const { slot, current, chosen } of slots.filter(({ change }) => change)) {
            logHHAuto(`  ${position + 1}. ${name}, slot ${slot}: ${describeGirlItem(current)} -> ${describeGirlItem(chosen)}`);
        }
    }
}

/**
 * Reads the inventory, plans, and shows the plan with an Equip button.
 * `girls` in team order, leader first, with what they wear now; `others` the
 * rest of the harem with what they wear. `keys` names the texts of the popup;
 * the default ones are those of the mode.
 */
export function previewTeamGear(
    mode: TeamGearMode, girls: TeamGearGirl[], others: TeamGearGirl[],
    getText: GetText, popup: Pick<ScriptPopup, "open">, workPause: WorkPauseControl,
    keys: PreviewKeys = defaultKeys(mode),
): Promise<void> {
    const title = getText(keys.title);
    const label: GetText = (labelId) => escapeHtml(getText(labelId));

    return runAlone(async () => {
        if (girls.length === 0) {
            showPopup(popup, title, `<p>${label('HHTeamGearNoGirls')}</p>`);
            return;
        }
        showPopup(popup, title, `<p>${label('HHTeamGearReading')}</p>${STATUS_HTML}`);
        let inventory: GirlGearItem[] | null = null;
        try {
            inventory = await withAutoLoopHeld('team gear', () => readGirlInventory(girls[0].id_girl, getText));
        } catch (error) {
            logHHAuto('Team gear: reading the inventory failed: ' + error);
        }
        workPause.touch('team gear');
        if (inventory === null) {
            showPopup(popup, title, `<p>${label('HHTeamGearReadFailed')}</p>`);
            return;
        }

        const plan = planTeamGear(girls, inventory, mode, others);
        logPlan(mode, plan, inventory, others);
        const names = new Map(others.map(({ id_girl, name }) => [id_girl, name]));
        for (const { id_girl, position, name } of plan) names.set(id_girl, `${position + 1}. ${name}`);
        showPopup(popup, title, planHtml(keys.intro, plan, names, label));
        findById('HHTeamGearApply').on('click', function () {
            void runAlone(async () => {
                $(this).addClass('tgDisabled');
                await equipTeamPlan(plan, names, getText, showStatus, workPause);
            });
        });
    });
}
