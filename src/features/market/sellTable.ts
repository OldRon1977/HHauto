// sellTable.ts -- The table of the sell dialog: a row per stat and one for the
// mythics, a column per rarity and slot type. A cell shows the unlocked and all
// loaded pieces in it; a click on a cell, row or column header locks or unlocks
// everything it covers.
//
// The pieces are counted with substrings of data-d. name_add and subtype are
// numbers there, followed by a comma, which keeps 1 from matching 10 to 16. A
// mythic piece with a name_add counts in the row of its stat and in the row of
// the mythics.

import type { GetText } from "../../core/feature/GetText";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import { findArmorSlots } from "../../game/marketPage";
import { applyStoredLocks, findSellableSlots } from "./sellLocks";
import {
    armorIdFromSlotData, readSellPresets, ruleKeyFromCellFilter, ruleKeyFromSlotData, SellPresets, setLockRules,
    storeSellPresets,
} from "./sellPresets";

const STATS = [...Array.from({ length: 16 }, (_unused, index) => String(index + 1)), 'mythic'];
const RARITIES = [
    { rarity: "common", label: "RarityCommon" },
    { rarity: "rare", label: "RarityRare" },
    { rarity: "epic", label: "RarityEpic" },
    { rarity: "legendary", label: "RarityLegendary" },
    { rarity: "mythic", label: "RarityMythic" },
];
const TYPES = [
    { type: "1", label: "equipementHead" },
    { type: "2", label: "equipementBody" },
    { type: "3", label: "equipementLegs" },
    { type: "4", label: "equipementFlag" },
    { type: "5", label: "equipementPet" },
    { type: "6", label: "equipementWeapon" },
];

const TABLE_STYLE = '.tItems {border-collapse: collapse;} '
    + '.tItems td,th {border: 1px solid #1B4F72;} '
    + '.tItemsColGroup {border: 3px solid #1B4F72;} '
    + '.tItemsTh1 {background-color: #2874A6;color: #fff;} '
    + '.tItemsTh2 {background-color: #3498DB;color: #fff;} '
    + '.tItemsTBody tr:nth-child(odd) {background-color: #85C1E9;} '
    + '.tItemsTBody tr:nth-child(even) {background-color: #D6EAF8;} '
    + '.tItemsTdItems[itemsLockStatus="allLocked"] {color: #FF0000} '
    + '.tItemsTdItems[itemsLockStatus="noneLocked"] {color: #1B4F72}'
    + '.tItemsTdItems[itemsLockStatus="someLocked"] {color: #FFA500}';

/** What a cell or header covers; "*" stands for all of them. */
interface Filter { stat: string; type: string; rarity: string }

function filterText({ stat, type, rarity }: Filter): string {
    return 'c:' + stat + ';t:' + type + ';r:' + rarity;
}

function readFilter(element: Element): Filter {
    const [stat, type, rarity] = (element.getAttribute("menuSellFilter") || '').split(";").map(part => part.split(":")[1]);
    return { stat, type, rarity };
}

/** The slots of one row of the table. */
function findStatSlots(stat: string): JQuery<HTMLElement> {
    // The row of the mythics is not a stat: they are counted by their rarity.
    const part = stat === 'mythic' ? '"rarity":"mythic"' : '"name_add":' + stat + ',';
    return findArmorSlots().filter('[data-d*=\'' + part + '\']');
}

function countPieces(statSlots: JQuery<HTMLElement>, { type, rarity }: Filter): { total: number; locked: number } {
    const pieces = statSlots
        .filter('[data-d*=\'"subtype":' + type + ',\']')
        .filter('[data-d*=\'"rarity":"' + rarity + '"\']');
    return { total: pieces.length, locked: pieces.filter('[menuSellLocked]').length };
}

function lockStatus(total: number, locked: number, ruleLocked: boolean): string {
    // Nothing to count: the stored rule says what the cell is.
    if (total === 0) return ruleLocked ? "allLocked" : "noneLocked";
    if (locked === 0) return "noneLocked";
    return locked === total ? "allLocked" : "someLocked";
}

function cellHtml(statSlots: JQuery<HTMLElement>, filter: Filter, presets: SellPresets): string {
    const { total, locked } = countPieces(statSlots, filter);
    const ruleLocked = presets.lockRules.includes(filter.stat + ';' + filter.type + ';' + filter.rarity);
    const shown = total === 0 ? "" : (total - locked) + '/' + total;
    return '   <td class="tItemsTdItems" itemsLockStatus="' + lockStatus(total, locked, ruleLocked)
        + '" menuSellFilter="' + filterText(filter) + '">' + shown + '</td>';
}

function rowTitleHtml(stat: string, getText: GetText): string {
    if (stat === 'mythic') return getText("RarityMythic");
    const extension = stat === '16' ? "svg" : "png";
    return '<img style="height:20px;width:20px" src="' + ConfigHelper.getHHScriptVars("baseImgPath")
        + '/pictures/misc/items_icons/' + stat + '.' + extension + '">';
}

function rowHtml(stat: string, presets: SellPresets, getText: GetText): string {
    const statSlots = findStatSlots(stat);
    const cells = RARITIES.flatMap(({ rarity }) =>
        TYPES.map(({ type }) => cellHtml(statSlots, { stat, type, rarity }, presets)));
    return '  <tr>'
        + '   <td class="type" menuSellFilter="' + filterText({ stat, type: '*', rarity: '*' }) + '">' + rowTitleHtml(stat, getText) + '</td>'
        + cells.join('')
        + '  </tr>';
}

function headHtml(getText: GetText): string {
    const rarityHeaders = RARITIES.map(({ rarity, label }) =>
        '   <th class="tItemsTh1" menuSellFilter="' + filterText({ stat: '*', type: '*', rarity }) + '" colspan="'
        + TYPES.length + '">' + getText(label) + '</th>');
    const typeHeaders = RARITIES.flatMap(({ rarity }) => TYPES.map(({ type, label }) =>
        '   <th class="tItemsTh2" menuSellFilter="' + filterText({ stat: '*', type, rarity }) + '">' + getText(label) + '</th>'));
    return ' <thead class="tItemsTHead">'
        + '  <tr>'
        + '   <th class="tItemsTh1">' + getText("Rarity") + '</th>'
        + rarityHeaders.join('')
        + '  </tr>'
        + '  <tr>'
        + '   <th class="tItemsTh2">' + getText("equipementCaracs") + '/' + getText("equipementType") + '</th>'
        + typeHeaders.join('')
        + '  </tr>'
        + ' </thead>';
}

function columnGroupsHtml(): string {
    const group = (span: string) => ' <colgroup class="tItemsColGroup">'
        + '  <col class="tItemsColRarity"' + span + '>'
        + ' </colgroup>';
    return group('') + RARITIES.map(() => group(' span="' + TYPES.length + '"')).join('');
}

function tableHtml(getText: GetText): string {
    const presets = readSellPresets();
    return '<table class="tItems">'
        + columnGroupsHtml()
        + headHtml(getText)
        + ' <tbody class="tItemsTBody">'
        + STATS.map((stat) => rowHtml(stat, presets, getText)).join('')
        + ' </tbody>'
        + '</table>';
}

/** The data cells a table cell, row or column header covers, as rule keys. */
function coveredRuleKeys({ stat, type, rarity }: Filter): string[] {
    const part = (stat === "*" ? '' : 'c:' + stat + ';')
        + (type === "*" ? '' : 't:' + type + ';')
        + (rarity === "*" ? '' : 'r:' + rarity);
    const keys: string[] = [];
    findById("menuSellList").find('td.tItemsTdItems[menuSellFilter*="' + part + '"]').each(function () {
        const key = ruleKeyFromCellFilter(this.getAttribute("menuSellFilter") || '');
        if (key !== null) keys.push(key);
    });
    return keys;
}

/** A row or column header is locked when every cell it covers is. */
function markHeaders(): void {
    const presets = readSellPresets();
    findById("menuSellList").find('[menuSellFilter]:not(td.tItemsTdItems)').each(function () {
        const keys = coveredRuleKeys(readFilter(this));
        const allLocked = keys.length > 0 && keys.every(key => presets.lockRules.includes(key));
        this.setAttribute("itemsLockStatus", allLocked ? "allLocked" : "noneLocked");
    });
}

// A click on a cell decides for every item in it, the exceptions of its loaded
// items included.
function dropOverrides(overrides: Record<string, boolean>, keys: string[]): void {
    findArmorSlots().each(function () {
        const d = this.getAttribute('data-d') || '';
        const key = ruleKeyFromSlotData(d);
        const id = armorIdFromSlotData(d);
        if (key !== null && id !== null && keys.includes(key)) delete overrides[id];
    });
}

function toggleCovered(element: Element, getText: GetText): void {
    const toLock = element.getAttribute("itemsLockStatus") !== "allLocked";
    const keys = coveredRuleKeys(readFilter(element));
    const presets = readSellPresets();
    presets.lockRules = setLockRules(presets.lockRules, keys, toLock);
    dropOverrides(presets.lockOverrides, keys);
    storeSellPresets(presets);
    applyStoredLocks();
    drawSellTable(getText);
    findById("menuSellCurrentCount").html(findSellableSlots().length + '');
}

/** Draw the table into the sell dialog, anew when it is already there. */
export function drawSellTable(getText: GetText): void {
    const list = findById("menuSellList");
    if (list.children('.tItems').length === 0) {
        GM_addStyle(TABLE_STYLE);
    }
    list.html(tableHtml(getText));
    markHeaders();
    list.find('[menuSellFilter]').each(function () {
        this.addEventListener("click", () => toggleCovered(this, getText));
    });
}
