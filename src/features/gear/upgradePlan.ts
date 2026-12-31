// upgradePlan.ts -- the previews of "Upgrade Gear" (market) and "Level-up gear"
// (team page): what a run would level, and the button that starts it.
//
// They list the items and leave the arithmetic to the game: how much material a
// level costs is not derivable (see upgrade.ts), and the upgrade page states it.

import { escapeHtml } from "../../core/escapeHtml";
import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { MYTHIC_MAX_LEVEL } from "../../game/armor";
import { findById } from "../../game/elementById";
import { GIRL_GEAR_MAX_LEVEL } from "../../game/gearUpgradePage";
import { fetchArmorInventory, readWornArmor } from "../../game/heroArmor";
import { readPlayerClass } from "../../game/HeroHelper";
import { SLOT_LABEL_IDS, SLOT_NAMES, TIER_LABEL_IDS, TIER_NAMES } from "./labels";
import { addPopupStyles, openGearPopup, showMessage } from "./popup";
import { runAlone } from "./runAlone";
import { resolveTheme } from "./theme";
import { countMaterialStock, pickGirlUpgradeTargets, pickUpgradeTargets, summariseNoTargets } from "./upgrade";
import type { NoUpgradeSummary, RawGirlArmor } from "./upgrade";
import { GIRL_RUN, HERO_RUN, startRun } from "./upgradeRun";

const POPUP_WIDTH_PX = 720;

/** Stuff Team's default, so the two team buttons start from the same floor. */
const DEFAULT_MONEY_TO_KEEP = 500_000_000;

type OpenPopup = Pick<ScriptPopup, "open">;

const startButton = (id: string, html: string) =>
    `<label class="myButton" id="${id}" style="font-size:14px;width:100%;text-align:center;">${html}</label>`;

function disable(button: JQuery<HTMLElement>): void {
    button.attr('disabled', 'disabled').css('opacity', '0.5');
}

/** An empty list has three different reasons, and only one of them is "you are
 *  done". Measured: the game turns a worn legendary away from the upgrade page
 *  under either query parameter, so nothing here can offer to level the rest of
 *  what the player wears. */
function noTargetsHtml({ reason, inInventory }: NoUpgradeSummary, label: GetText): string {
    switch (reason) {
        case 'none-equipped':
            // The count is appended, not interpolated: the translations carry
            // no placeholders anywhere, and "label: N" reads the same in all
            // four languages.
            return `<p>${label('HHGearUpgradeNoneEquipped')}</p>`
                + `<p style="color:#aaa;">${label('HHGearUpgradeInInventory')}: ${inInventory}</p>`;
        case 'no-mythic-owned':
            return `<p>${label('HHGearUpgradeNoneOwned')}</p>`;
        case 'all-at-cap':
            return `<p>${label('HHGearUpgradeAllAtCap')}</p>`;
    }
}

/** "Upgrade Gear": the mythics the hero is wearing, towards the cap. */
export function previewHeroUpgrade(getText: GetText, popup: OpenPopup, workPause: WorkPauseControl): Promise<void> {
    const title = getText('HHGearUpgrade');
    const label: GetText = (labelId) => escapeHtml(getText(labelId));

    return runAlone(async () => {
        try {
            // A missing theme does not stop this button. What gets upgraded is
            // what the player is wearing, and that is known without a team; the
            // theme only sharpens the order. The equip buttons do stop, because
            // they choose items and a guessed theme would put the wrong one on.
            const theme = resolveTheme();
            const playerClass = readPlayerClass();
            if (playerClass === null) {
                showMessage(popup, title, label('HHGearMsgNoClass'));
                return;
            }

            showMessage(popup, title, label('HHGearMsgReading'));
            const inventory = await fetchArmorInventory();
            if (inventory === null) {
                showMessage(popup, title, label('HHGearMsgNoInventory'));
                return;
            }
            const items = [...readWornArmor(), ...inventory];
            const targets = pickUpgradeTargets(items, playerClass, theme);
            const stock = countMaterialStock(items);

            logHHAuto(`Gear [Upgrade Gear]: ${targets.length} worn mythic(s) below level ${MYTHIC_MAX_LEVEL},`
                + ` material stock ${stock.legendary} legendary + ${stock.epic} epic.`
                + (theme ? ` Order by team theme "${theme}" and class.`
                    : ' No team theme known, so the order is by class match and slot only.'));
            for (const { slot, name, level, tier } of targets) {
                logHHAuto(`  Slot ${slot} (${SLOT_NAMES[slot]}): ${name} at level ${level} [${TIER_NAMES[tier]}]`);
            }
            if (targets.length === 0) {
                showMessage(popup, title, noTargetsHtml(summariseNoTargets(items), label));
                return;
            }

            const rows = targets.map(({ slot, name, level, tier }) =>
                `<tr><td>${slot} ${label(SLOT_LABEL_IDS[slot])}</td><td>${escapeHtml(name)}</td>`
                + `<td class="num">lvl ${level}</td><td style="color:#aaa;">${label(TIER_LABEL_IDS[tier])}</td></tr>`).join('');
            openGearPopup(popup, title, `
            <p>${label('HHGearUpgradeIntro')} (${MYTHIC_MAX_LEVEL})</p>
            ${theme ? '' : `<p style="color:#aaa;">${label('HHGearUpgradeNoThemeNote')}</p>`}
            <table>
                <tr><th>${label('HHGearColSlot')}</th><th>${label('HHGearColItem')}</th><th>${label('HHGearColLevel')}</th>`
                + `<th>${label('HHGearColWorth')}</th></tr>
                ${rows}
            </table>
            <p><b>${label('HHGearMaterialLegendary')}:</b> ${stock.legendary.toLocaleString()},
               <b>${label('HHGearMaterialEpic')}:</b> ${stock.epic.toLocaleString()}. ${label('HHGearMythicsNeverUsed')}</p>
            <p style="color:#aaa;font-size:11px;">${label('HHGearUpgradeFootnote')}</p>
            ${startButton('HHGearUpgradeStart', `${label('HHGearUpgradeStart')} (${targets.length}), ${label('HHGearStartingWith')}
                ${escapeHtml(targets[0].name)} (${label('HHGearColSlot')} ${targets[0].slot})`)}`, POPUP_WIDTH_PX);

            findById('HHGearUpgradeStart').on('click', function () {
                disable($(this));
                startRun(HERO_RUN, targets.map(({ id_member_armor, name, slot }) => ({ id: id_member_armor, name, slot })), workPause);
            });
        } catch (error) {
            logHHAuto('Gear: Upgrade Gear failed before any change was made: ' + error);
            showMessage(popup, title, label('HHGearMsgFailed'));
        }
    });
}

/**
 * "Level-up gear": the team's worn mythics below level 10, one after the other.
 *
 * `girls` in team order, leader first, each with the armor the page loaded
 * with (availableGirls). The run stops for good at the first item the material
 * cannot take one level further, because every later item would find the same
 * empty stock; that item keeps the levels it got. It also stops before a level
 * whose price would take the money below the floor.
 */
export function previewGirlUpgrade(
    girls: { id_girl: number; name: string; armor: RawGirlArmor[] }[],
    getText: GetText, getTooltip: GetText, popup: OpenPopup, workPause: WorkPauseControl,
): void {
    addPopupStyles();
    const title = getText('HHGirlGearLevelUp');
    const label: GetText = (labelId) => escapeHtml(getText(labelId));
    const targets = pickGirlUpgradeTargets(girls)
        .map((target) => ({ ...target, girlName: girls[target.position].name }));

    logHHAuto(`Gear [Level-up gear]: ${targets.length} worn mythic(s) below level ${GIRL_GEAR_MAX_LEVEL}`
        + ` on ${girls.length} team girl(s).`);
    for (const { position, girlName, slot, name, level } of targets) {
        logHHAuto(`  ${position + 1}. ${girlName}, slot ${slot}: ${name} at level ${level}`);
    }
    if (targets.length === 0) {
        showMessage(popup, title, `<p>${label('HHGirlGearNone')}</p>`);
        return;
    }

    const rows = targets.map(({ position, girlName, slot, name, level }) =>
        `<tr><td class="num">${position + 1}</td><td>${escapeHtml(girlName)}</td>`
        + `<td>${slot} ${label(SLOT_LABEL_IDS[slot])}</td><td>${escapeHtml(name)}</td>`
        + `<td class="num">lvl ${level}</td></tr>`).join('');
    openGearPopup(popup, title, `
            <p>${label('HHGirlGearIntro')}</p>
            <table>
                <tr><th>#</th><th>${label('HHGirlGearColGirl')}</th><th>${label('HHGearColSlot')}</th>`
                + `<th>${label('HHGearColItem')}</th><th>${label('HHGearColLevel')}</th></tr>
                ${rows}
            </table>
            <div class="rowLine" style="display:flex;align-items:center;">
                <span class="hudSC_mix_icn"></span>
                <div style="padding:10px;" class="tooltipHH">
                    <span class="tooltipHHtext">${getTooltip('StuffTeamMoney')}</span>
                    <label for="HHGirlGearMoneyToKeep">${label('StuffTeamMoney')}</label>
                    <input id="HHGirlGearMoneyToKeep" class="maxMoneyInputField" style="width:150px;height:20px"
                        required pattern="[0-9 ]+" type="text" value="${DEFAULT_MONEY_TO_KEEP}">
                </div>
            </div>
            <p style="color:#aaa;font-size:11px;">${label('HHGirlGearFootnote')}</p>
            ${startButton('HHGirlGearStart', `${label('HHGirlGearStart')} (${targets.length})`)}`, POPUP_WIDTH_PX);

    findById('HHGirlGearStart').on('click', function () {
        const moneyToKeep = Number(String(findById('HHGirlGearMoneyToKeep').val()).replace(/\s/g, ''));
        if (!Number.isFinite(moneyToKeep) || moneyToKeep < 0) return;
        disable($(this));
        startRun(GIRL_RUN, targets.map(({ id, girlName, name, slot }) => (
            { id, name: `${girlName} / ${name}`, slot, moneyToKeep }
        )), workPause);
    });
}
