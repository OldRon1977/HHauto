// ui.ts -- the HH Gear button on the market's armor tab and the menu behind it.

import { nowMs } from "../../core/clock";
import { escapeHtml } from "../../core/escapeHtml";
import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import { clickArmorTab, findArmorActions, hasArmorTab, isArmorTabOpen, onTabClick } from "../../game/myHeroTabs";
import { getPage } from "../../game/PageHelper";
import { previewBestGear } from "./bestGear";
import { addPopupStyles, showMessage } from "./popup";
import { isArmorTabWanted } from "./state";

/** What the menu needs of the rest of the script. */
export interface GearMenuActions {
    /** Hands a running upgrade on to its next item, whatever tab is open. */
    continueUpgrades: () => void;
    /** The player starts to work here: the blocks have to wait. */
    startWork: () => void;
    upgrade: () => void;
    markKeepers: () => void;
}

const BUTTONS_ID = "HHGearButtons";
const MENU_ID = "HHGearMenu";

const TAB_CLICK_INTERVAL_MS = 1500;
const MAX_TAB_CLICKS = 10;
/** The market swaps the tab a moment after the click. */
const TAB_SWITCH_MS = 400;

// Per page load; a reload starts this file anew.
let tabClickedAtMs = 0;
let tabClickCount = 0;
let isWatchingTabs = false;

/**
 * Opens the armor tab when the last page asked for it. True while the tab is
 * still on its way.
 *
 * The wish is cleared only once the work is done: the tab clicked on this page
 * and open. An armor tab open without a click is the page before the reload.
 */
function reopenArmorTab(): boolean {
    if (!isArmorTabWanted.read()) return false;
    if (tabClickCount > 0 && (isArmorTabOpen() || tabClickCount >= MAX_TAB_CLICKS)) {
        logHHAuto(`Gear: armor tab ${isArmorTabOpen() ? 'open' : 'still closed'} after ${tabClickCount} click(s).`);
        isArmorTabWanted.clear();
        return false;
    }
    if (!hasArmorTab() || isArmorTabOpen()) return false;
    if (nowMs() - tabClickedAtMs >= TAB_CLICK_INTERVAL_MS) {
        tabClickedAtMs = nowMs();
        tabClickCount++;
        logHHAuto(`Gear: opening the armor tab after the reload (try ${tabClickCount}).`);
        clickArmorTab();
    }
    return true;
}

function addButtonStyles(): void {
    GM_addStyle('#HHGearButtons{display:flex;margin-left:10px;align-items:center;}'
        + '#HHGearButtons .tooltipHH{margin:0;padding:0;}'
        + '#HHGearButtons .myButton{display:flex;align-items:center;justify-content:center;'
        + 'box-sizing:border-box;width:90px;height:34px;margin:0;padding:2px 4px;'
        + 'font-size:11px;line-height:12px;text-align:center;overflow:hidden;}'
        + '#HHGearMenuList{list-style:none;margin:0;padding:0;}'
        + '#HHGearMenuList li{padding:0;margin:0 0 6px 0;}'
        + '#HHGearMenuList a{display:block;padding:7px 10px;border:1px solid #ffa23e;'
        + 'border-radius:4px;color:#000;font-weight:bold;text-decoration:none;cursor:pointer;}'
        + '#HHGearMenuList a:hover{background:rgba(255,162,62,.18);}'
        + '#HHGearMenuList .sub{display:block;color:#444;font-weight:normal;'
        + 'font-size:11px;margin-top:2px;}'
        // The keep marker. Anchored to the slot itself so it rides along
        // when the inventory re-renders a row.
        + '#player-inventory-armor .slot{position:relative;}'
        + '.HHKeepMark{position:absolute;top:0;right:0;width:22px;height:22px;z-index:5;'
        + 'pointer-events:none;background-repeat:no-repeat;background-size:22px 22px;}');
}

/** Tooltips carry markup; the menu shows them as a line of plain text. */
function stripTags(html: string): string {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function openMenu(getText: GetText, getTooltip: GetText, popup: ScriptPopup): void {
    const entry = (action: string, labelId: string) =>
        `<li><a data-gear-action="${action}">${escapeHtml(getText(labelId))}`
        + `<span class="sub">${escapeHtml(stripTags(getTooltip(labelId)))}</span></a></li>`;
    showMessage(popup, getText(MENU_ID),
        '<ul id="HHGearMenuList">'
        + entry('current', 'HHGearCurrentBest')
        + entry('possible', 'HHGearPossibleBest')
        + entry('upgrade', 'HHGearUpgrade')
        + entry('keep', 'HHGearMarkKeep')
        + '</ul>');
}

/**
 * Adds the button in the row of the game's own ones.
 *
 * One narrow button, not one per action. Measured on the live page: between
 * the game's Level-up/Equip buttons and the right edge of the row there are
 * 150 device px (~98 CSS px) of width and 115 (~75) of height -- room for two
 * buttons, not four, and the fourth was drawn over the Equipped Items panel
 * where it could not be clicked.
 */
function addButton(row: JQuery<HTMLElement>, getText: GetText, getTooltip: GetText, popup: ScriptPopup, actions: GearMenuActions): void {
    addButtonStyles();
    addPopupStyles();
    row.append(`<div id="${BUTTONS_ID}"><div class="tooltipHH">`
        + `<span class="tooltipHHtext">${getTooltip(MENU_ID)}</span>`
        + `<label class="myButton" id="${MENU_ID}">${getText(MENU_ID)}</label>`
        + `</div></div>`);
    // The gear work on the market is a sequence like the team's: preview,
    // Equip (a reload), Upgrade Gear over the upgrade pages. The pipeline
    // waits from the first click (WorkPause.ts).
    findById(MENU_ID).on("click", () => {
        actions.startWork();
        openMenu(getText, getTooltip, popup);
    });

    // Delegated: the entries live in the popup, which is rebuilt each time.
    $(document).off('click.hhgear').on('click.hhgear', '#HHGearPreview [data-gear-action]', function () {
        const action = (this as HTMLElement).dataset.gearAction;
        if (action === 'current' || action === 'possible') void previewBestGear(action, getText, popup);
        else if (action === 'upgrade') actions.upgrade();
        else if (action === 'keep') actions.markKeepers();
    });
}

/**
 * Adds the button while the armor tab is open and takes it away on another
 * one. Runs on every tick on the market and after every click on a tab: the
 * market swaps tabs without a page load, and it opens on Boosters.
 */
export function showGearMenu(getText: GetText, getTooltip: GetText, popup: ScriptPopup, actions: GearMenuActions): void {
    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDShop")) return;

    actions.continueUpgrades();
    if (!isWatchingTabs) {
        isWatchingTabs = true;
        onTabClick(() => {
            setTimeout(() => showGearMenu(getText, getTooltip, popup, actions), TAB_SWITCH_MS);
        });
    }
    if (reopenArmorTab()) return;

    if (!isArmorTabOpen()) {
        findById(BUTTONS_ID).remove();
        return;
    }

    const row = findArmorActions();
    if (row.length === 0) return;
    // The test is on the container, not on the button: a test on one button's
    // id goes stale as soon as the buttons change, and every tab switch then
    // appends another block. Removing the extras lets a page that already
    // collected some repair itself.
    const existing = row.find(`[id="${BUTTONS_ID}"]`);
    if (existing.length > 0) {
        existing.slice(1).remove();
        return;
    }
    addButton(row, getText, getTooltip, popup, actions);
}
