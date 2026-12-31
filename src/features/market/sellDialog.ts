// sellDialog.ts -- The sell tools on the armor tab of the market: the buttons
// Sell, Lock and Mask, their menu commands, and the sell dialog.

import { callItOnce } from "../../core/callItOnce";
import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { findById } from "../../game/elementById";
import { findArmorList, findArmorSlots, readOpenTab } from "../../game/marketPage";
import { startSale } from "./sale";
import { createInventoryLoading } from "./sellLoading";
import { applyStoredLocks, findSellableSlots, toggleLockedVisibility, toggleSelectedLock } from "./sellLocks";
import { readSellPresets, SELL_MAX_ITEMS_PATTERN, SELL_NUMBER_PATTERN, storeSellPresets } from "./sellPresets";
import { drawSellTable } from "./sellTable";

const DIALOG_ID = "SellDialog";
const MENU_IDS = ["menuSell", "menuSellLock", "menuSellMaskLocked"];

const DIALOG_STYLE = '#SellDialog .close {   position: absolute;   top: 0;   right: 30px;   transition: all 200ms;   font-size: 50px;   font-weight: bold;   text-decoration: none;   color: #333; } '
    + '#SellDialog .close:hover {   color: #06D85F; }'
    + '#SellDialog p { font-size: 15px; }'
    + '#SellDialog p.intro { margin: 0; }'
    + '#SellDialog .myButton { font-size: 12px; min-width: 100px; text-align: center; }'
    + '#SellDialog td.type { text-align: center; }';

const addDialogStyleOnce = callItOnce(() => { GM_addStyle(DIALOG_STYLE); });

/** What the tools on the page have bound outside their own elements. */
let boundTools: {
    commandIds: ReturnType<typeof GM_registerMenuCommand>[];
    loading: ReturnType<typeof createInventoryLoading>;
} | null = null;

function toolButtonHtml(id: string, right: number, getText: GetText, getTooltip: GetText): string {
    return '<div style="position: absolute;right: ' + right + 'px;top: 70px" class="tooltipHH"><span class="tooltipHHtext">' + getTooltip(id)
        + '</span><label style="width:70px" class="myButton" id="' + id + '">' + getText(id) + '</label></div>';
}

/** A field or button of the dialog with its tooltip. */
function tooltipHtml(tooltip: string, content: string): string {
    return '<div style="padding:10px;" class="tooltipHH"><span class="tooltipHHtext">' + tooltip + '</span>' + content + '</div>';
}

function dialogButtonHtml(id: string, getText: GetText, getTooltip: GetText): string {
    return tooltipHtml(getTooltip(id), '<label class="myButton" id="' + id + '">' + getText(id) + '</label>');
}

function loadRowHtml(getText: GetText, getTooltip: GetText): string {
    return '<div class="HHMenuRow" id="menuSellLoadRow" style="align-items:center;">'
        + '<p id="menuSellMaxLabel">' + getText("menuSellMaxItems") + '</p>'
        + tooltipHtml(getTooltip("menuSellMaxItems"), '<input id="menuSellMaxItems" style="width:8em;height:20px" required pattern="'
            + SELL_MAX_ITEMS_PATTERN + '" type="text" value="all">')
        + dialogButtonHtml("menuSellLoad", getText, getTooltip)
        + '</div>';
}

function sellRowHtml(getText: GetText, getTooltip: GetText): string {
    return '<div id="menuSellHide" style="display:none">'
        + '<p id="menuSellList" style="margin:0;"></p>'
        + '<div class="HHMenuRow">'
        + dialogButtonHtml("menuSellButton", getText, getTooltip)
        + tooltipHtml(getTooltip("menuSellNumber"), '<input id="menuSellNumber" style="width:80%;height:20px" required pattern="'
            + SELL_NUMBER_PATTERN + '" type="text" value="0">')
        + '</div>'
        + '</div>';
}

function soldRowHtml(getText: GetText): string {
    return '<div id="menuSoldHide" style="display:none">'
        + '<div class="HHMenuRow">'
        + '<p>' + getText("menuSoldText") + '</p>'
        + '<p id="menuSoldCurrentCount">0</p>'
        + '</div>'
        + '<p id="menuSoldMessage">0</p>'
        + '</div>';
}

function dialogHtml(getText: GetText, getTooltip: GetText): string {
    return '<dialog style="overflow-y:auto;max-width:95%;max-height:95%;"id="SellDialog"><a class="close" id="SellDialogClose">&times;</a><form stylemethod="dialog">'
        + '<div style="padding:0 10px; display:flex;flex-direction:column;">'
        + '<p class="intro">' + getText("menuSellText") + '</p>'
        + '<div class="HHMenuRow">'
        + '<p>' + getText("menuSellCurrentCount") + '</p>'
        + '<p id="menuSellCurrentCount">0</p>'
        + '</div>'
        + loadRowHtml(getText, getTooltip)
        + '<div id="menuSellStop" style="display:none"><label style="width:80px" class="myButton" id="menuSellStopButton">' + getText("OptionStop") + '</label></div>'
        + sellRowHtml(getText, getTooltip)
        + soldRowHtml(getText)
        + '</div>'
        + '<menu> <label style="margin-left:800px" class="myButton" id="menuSellCancel">' + getText("OptionCancel") + '</label></menu></form></dialog>';
}

function findDialog(): HTMLDialogElement {
    return findById(DIALOG_ID)[0] as HTMLDialogElement;
}

function findInput(id: string): HTMLInputElement {
    return findById(id)[0] as HTMLInputElement;
}

function showSellableCount(): void {
    findById("menuSellCurrentCount").html(findSellableSlots().length + '');
}

function storeSellNumber(amount: number): void {
    if (Number.isInteger(amount) && amount >= 0) {
        const presets = readSellPresets();
        presets.sellNumber = amount;
        storeSellPresets(presets);
    }
}

function displayDialog(getText: GetText): void {
    const dialog = findDialog();
    if (typeof dialog.showModal !== "function") {
        alert("The <dialog> API is not supported by this browser");
        logHHAuto("The <dialog> API is not supported by this browser");
        return;
    }
    // The presets of the last visit; the player can still change
    // both before loading and before selling.
    const presets = readSellPresets();
    findInput("menuSellMaxItems").value = presets.maxItems;
    findInput("menuSellNumber").value = presets.sellNumber + '';
    applyStoredLocks();
    showSellableCount();
    if (findById("menuSellList").children('.tItems').length === 0) {
        drawSellTable(getText);
    }
    findById("menuSellHide").css("display","block");
    dialog.showModal();
    findById("menuSellHide").css("display","none");
    findById("menuSoldHide").css("display","none");
    findInput("menuSellMaxItems").focus();
}

function closeDialog(): void {
    const dialog = findDialog();
    if (typeof dialog.showModal !== "function") {
        alert("The <dialog> API is not supported by this browser");
        return;
    }
    findArmorSlots().filter('[canBeSold]').removeAttr('canBeSold');
    dialog.close();
}

function bindLoading(loading: ReturnType<typeof createInventoryLoading>): void {
    findById("menuSellStop").on("click", function () {
        this.style.display = "none";
        loading.stop();
    });
    findById("menuSellLoad").on("click", loading.start);
    findById("menuSellMaxItems").on("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); loading.start(); }
    });
}

function bindSale(getText: GetText): void {
    const field = findById("menuSellNumber");
    field.on("keydown", function (e) {
        if (e.key === "Enter") e.preventDefault();
    });
    field.on("change", () => storeSellNumber(Number(findInput("menuSellNumber").value)));
    findById("menuSellButton").on("click", () => {
        const amount = Number(findInput("menuSellNumber").value);
        storeSellNumber(amount);
        if (amount > 0) {
            logHHAuto("Starting selling " + amount + " items.");
            startSale(getText);
        }
    });
}

function addSellTools(getText: GetText, getTooltip: GetText): void {
    addDialogStyleOnce();
    const sellButton = toolButtonHtml("menuSell", 300, getText, getTooltip) + dialogHtml(getText, getTooltip);
    const lockButton = toolButtonHtml("menuSellLock", 220, getText, getTooltip);
    const maskButton = toolButtonHtml("menuSellMaskLocked", 140, getText, getTooltip);
    // One loading per dialog: it is created with a new dialog only.
    const loading = createInventoryLoading(getText);
    const display = () => displayDialog(getText);

    findArmorList().append(sellButton);
    findById("menuSell").on("click", display);
    findById("menuSellCancel").on("click", closeDialog);
    findById("SellDialogClose").on("click", closeDialog);
    bindLoading(loading);
    bindSale(getText);

    findArmorList().append(lockButton);
    findById("menuSellLock").on("click", toggleSelectedLock);
    findArmorList().append(maskButton);
    findById("menuSellMaskLocked").on("click", toggleLockedVisibility);

    applyStoredLocks();
    boundTools = {
        commandIds: [
            GM_registerMenuCommand(getText("menuSell"), display),
            GM_registerMenuCommand(getText("menuSellLock"), toggleSelectedLock),
            GM_registerMenuCommand(getText("menuSellMaskLocked"), toggleLockedVisibility),
        ],
        loading,
    };
    $(document).on('ajaxComplete', loading.onInventoryAnswer);
}

function removeSellTools(): void {
    try {
        if (boundTools !== null) {
            boundTools.loading.abandon();
            $(document).off('ajaxComplete', boundTools.loading.onInventoryAnswer);
            for (const commandId of boundTools.commandIds) GM_unregisterMenuCommand(commandId);
            boundTools = null;
        }
        for (const menu of MENU_IDS) findById(menu).remove();
        findById(DIALOG_ID).remove();
    } catch (e) {
        logHHAuto("Catched error : Couldn't remove " + DIALOG_ID + " menu : " + e);
    }
}

/** Runs on every tick on the market: adds the tools on the armor tab, removes them on another. */
export function showSellTools(getText: GetText, getTooltip: GetText): void {
    const isThere = findById(DIALOG_ID).length > 0;
    if (readOpenTab() !== "armor") {
        if (isThere || boundTools !== null) removeSellTools();
        return;
    }
    if (isThere) {
        applyStoredLocks();
        showSellableCount();
        return;
    }
    // A redraw of the tab drops the dialog, not what the tools have bound.
    if (boundTools !== null) removeSellTools();
    addSellTools(getText, getTooltip);
}
