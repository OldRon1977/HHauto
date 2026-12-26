// bestGear.ts -- "Current Best Gear" and "Possible Best Gear": gathers the
// items, shows the plan, and equips it when the player says so.

import { escapeHtml } from "../../core/escapeHtml";
import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import { logHHAuto } from "../../core/log/log";
import type { ArmorItem } from "../../game/armor";
import { findById } from "../../game/elementById";
import { fetchArmorInventory, readWornArmor } from "../../game/heroArmor";
import { HeroHelper, readPlayerClass } from "../../game/HeroHelper";
import type { TeamTheme } from "../../mechanics/teamTheme";
import { equipPlan } from "./act";
import { planCurrentBest, planPossibleBest } from "./decide";
import type { GearMode, GearPlan } from "./decide";
import { formatSigned, formatSignedPoints, logPlan } from "./describe";
import { SLOT_LABEL_IDS, TIER_LABEL_IDS } from "./labels";
import { openGearPopup, showMessage } from "./popup";
import { runAlone } from "./runAlone";
import { resolveTheme } from "./theme";

/**
 * Worn items and inventory in one list.
 *
 * Keyed by source as well as id. The worn panel and the inventory draw their
 * ids from two different spaces that overlap in range (measured: inventory
 * 567,162..2,136,163,515, worn 464,128..2,806,648), so a bare numeric key can
 * collide and silently drop whichever item lost the merge -- taking a
 * candidate out of the running with no error anywhere.
 */
function mergeItems(worn: ArmorItem[], inventory: ArmorItem[]): ArmorItem[] {
    const byKey = new Map<string, ArmorItem>();
    for (const item of [...worn, ...inventory]) {
        const key = `${item.equipped ? 'eq' : 'inv'}:${item.id_member_armor}`;
        if (!byKey.has(key)) byKey.set(key, item);
    }
    return [...byKey.values()];
}

// Numbers are appended to the labels, not interpolated into them: the
// translations carry no placeholders.
function planRowsHtml(plan: GearPlan, mode: GearMode, label: GetText): string {
    return plan.picks.map((pick) => {
        const slot = `${pick.slot} ${label(SLOT_LABEL_IDS[pick.slot])}`;
        if (!pick.chosen) {
            return `<tr><td>${slot}</td><td colspan="4" style="color:#aaa;">${label('HHGearNoItemOwned')}</td></tr>`;
        }
        const item = `${escapeHtml(pick.chosen.name)} (${pick.chosen.rarity} lvl${pick.chosen.level})`;
        const tier = `<span style="color:#aaa;">${label(TIER_LABEL_IDS[pick.tier])}</span>`;
        if (!pick.changed) {
            return `<tr style="color:#aaa;"><td>${slot}</td><td>${label('HHGearKeepLabel')} ${item}</td>`
                + `<td>${tier}</td><td class="num">&mdash;</td><td class="num">&mdash;</td></tr>`;
        }
        const warning = pick.projectionUnreliable
            ? ` <span style="color:#fc6;" title="${label('HHGearCurveWarning')}">&#9888;</span>`
            : '';
        const resonance = mode === 'possible'
            ? `${formatSignedPoints(pick.projectedResonanceDelta ?? 0)}`
              + `<br/><span style="color:#aaa;font-size:10px;">${label('HHGearNowLabel')} ${formatSignedPoints(pick.resonanceDelta)}</span>`
            : formatSignedPoints(pick.resonanceDelta);
        return `<tr><td>${slot}</td><td>${item}${warning}</td><td>${tier}</td>`
            + `<td class="num" style="color:${pick.caracDelta < 0 ? '#f88' : '#7f7'};">${formatSigned(pick.caracDelta)}</td>`
            + `<td class="num">${resonance}</td></tr>`;
    }).join('');
}

function summaryHtml(plan: GearPlan, mode: GearMode, label: GetText): string {
    if (mode === 'possible') {
        return `<p><b>${label('HHGearCaracPointsToday')}: ${formatSigned(plan.totalCaracDelta)}</b><br/>`
            + `${label('HHGearResonanceOnceLevelled')}: ${formatSignedPoints(plan.totalProjectedResonanceDelta ?? 0)}</p>`
            + `<p>${label('HHGearGapNote')}</p>`;
    }
    return `<p><b>${label('HHGearCaracPoints')}: ${formatSigned(plan.totalCaracDelta)},`
        + ` ${label('HHGearActiveResonance')}: ${formatSignedPoints(plan.totalResonanceDelta)}</b></p>`;
}

function showPlan(title: string, theme: TeamTheme, plan: GearPlan, mode: GearMode, getText: GetText, popup: ScriptPopup): void {
    const label: GetText = (labelId) => escapeHtml(getText(labelId));
    const resonanceHead = label(mode === 'possible' ? 'HHGearColResonanceAtCap' : 'HHGearColResonance');
    const button = plan.changes.length === 0
        ? `<p style="color:#7f7;">${label('HHGearNothingToChange')}</p>`
        : `<label class="myButton" id="HHGearExecute" style="font-size:14px;width:100%;text-align:center;">`
          + `${label('HHGearEquipPlanned')} (${plan.changes.length})</label>`;

    openGearPopup(popup, title, `
            <p>${label('HHGearHeroClass')}: <b>${HeroHelper.getClass()}</b>, ${label('HHGearTeamTheme')}: <b>${escapeHtml(theme)}</b>.
               ${label('HHGearRankingNote')}</p>
            <table>
                <tr><th>${label('HHGearColSlot')}</th><th>${label('HHGearColItem')}</th><th>${label('HHGearColWhy')}</th>`
            + `<th>${label('HHGearColCaracs')}</th><th>${resonanceHead}</th></tr>
                ${planRowsHtml(plan, mode, label)}
            </table>
            ${summaryHtml(plan, mode, label)}
            <p id="HHGearStatus" style="color:#ffb827;"></p>
            ${button}`, 760);

    findById('HHGearExecute').on('click', function () {
        $(this).attr('disabled', 'disabled').css('opacity', '0.5');
        void equipPlan(plan, getText, (text) => { findById('HHGearStatus').text(text); });
    });
}

/** Gathers everything, builds the plan, and shows it. Nothing is changed
 *  until the player presses the button in the preview. */
export function previewBestGear(mode: GearMode, getText: GetText, popup: ScriptPopup): Promise<void> {
    // The popup title follows the menu language; modeName stays English for the log.
    const modeName = mode === 'current' ? 'Current Best Gear' : 'Possible Best Gear';
    const title = getText(mode === 'current' ? 'HHGearCurrentBest' : 'HHGearPossibleBest');
    const showText = (labelId: string) => showMessage(popup, title, escapeHtml(getText(labelId)));

    return runAlone(async () => {
        try {
            const theme = resolveTheme();
            if (!theme) {
                logHHAuto('Gear: No team theme known yet. Open your team page once -- the "Change team"'
                    + ' button on the league page gets you there -- and the theme is picked up on the'
                    + ' way in. Nothing needs to be built. Picking gear on a guessed theme would equip'
                    + ' the wrong items, which is why this stops instead. Nothing was changed.');
                showText('HHGearMsgNoTheme');
                return;
            }

            const playerClass = readPlayerClass();
            if (playerClass === null) {
                logHHAuto('Gear: hero class is ' + HeroHelper.getClass() + ', aborting -- nothing was changed.');
                showText('HHGearMsgNoClass');
                return;
            }

            showText('HHGearMsgReading');
            const inventory = await fetchArmorInventory();
            if (inventory === null) {
                showText('HHGearMsgNoInventory');
                return;
            }

            const worn = readWornArmor();
            if (worn.length === 0) {
                // Either the hero really wears nothing, or the equipped panel
                // moved. Both end with a plan whose "costs you today" column
                // is measured against an empty slot, so say so out loud.
                logHHAuto('Gear: read 0 equipped items from #equiped .armor div[id_item].'
                    + ' The per-slot cost below is measured against an empty slot.');
            }

            const buildPlan = mode === 'current' ? planCurrentBest : planPossibleBest;
            const plan = buildPlan(mergeItems(worn, inventory), playerClass, theme);
            logPlan(modeName, theme, plan, mode);
            showPlan(title, theme, plan, mode, getText, popup);
        } catch (error) {
            logHHAuto('Gear: ' + modeName + ' failed before any change was made: ' + error);
            showText('HHGearMsgFailed');
        }
    });
}
