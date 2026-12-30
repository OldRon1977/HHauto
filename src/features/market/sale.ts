// sale.ts -- The sale of the sell dialog: selects and sells one piece after the
// other, up to the amount the player asked for.

import type { GetText } from "../../core/feature/GetText";
import { safeJsonParse } from "../../core/json";
import { logHHAuto } from "../../core/log/log";
import { afterRandomPause } from "../../core/randomPause";
import { resumeIdleAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { findById } from "../../game/elementById";
import { HeroHelper } from "../../game/HeroHelper";
import { clickSell, findArmorList, readShownClass, scrollInventoryToTop } from "../../game/marketPage";
import { findSellableSlots } from "./sellLocks";
import { drawSellTable } from "./sellTable";
import { ArmorPiece, findSparePieces } from "./setPieces";

interface Sale {
    getText: GetText;
    initialCount: number;
    itemsToSell: number;
    playerClass: number | string | undefined;
}

// A short sale may end before the tick that was scheduled at its start, a
// longer one ends after the last tick: only then the loop needs a new one.
function endSale(): void {
    findById("menuSellHide").css("display","block");
    resumeIdleAutoLoop();
}

function endSaleWithMessage(sale: Sale, messageId: string): void {
    findById("menuSoldMessage").html(sale.getText(messageId));
    drawSellTable(sale.getText);
    endSale();
}

/** Whether the player has left the armor inventory or the dialog. */
function isSaleAbandoned(): boolean {
    const dialog = findById("SellDialog")[0] as HTMLDialogElement;
    if (findArmorList().length === 0) {
        logHHAuto('Wrong tab');
        return true;
    }
    if (!dialog.open) {
        logHHAuto('Sell Dialog closed, stopping');
        return true;
    }
    return false;
}

/** The id of the text that says why the sale is over, null while it goes on. */
function findEndMessageId(sale: Sale, currentCount: number): string | null {
    if (currentCount === 0) {
        logHHAuto('no more items for sale');
        return "menuSoldMessageNoMore";
    }
    if (sale.initialCount < currentCount) {
        logHHAuto('Some items was loaded in the background, can\'t continue');
        return "menuSoldMessageErrorLoaded";
    }
    if ((sale.initialCount - currentCount) >= sale.itemsToSell) {
        logHHAuto('Reach wanted sold items.');
        return "menuSoldMessageReachNB";
    }
    return null;
}

/** Sells the selected piece; a legendary one only once it is released. */
function sellSelected(sale: Sale, available: JQuery<HTMLElement>): boolean {
    const selected = available.filter('.selected');
    if (selected.length === 0) return false;
    const canSell = selected.filter(':not(.legendary),[canBeSold]').length > 0;
    logHHAuto('can be sold ' + canSell + ' : ' + selected[0].getAttribute('data-d'));
    if (!canSell) return false;
    clickSell();
    const soldCount = sale.initialCount - available.length + 1;
    findById("menuSoldCurrentCount").html(soldCount + "/" + sale.itemsToSell);
    findById("menuSellCurrentCount").html(findSellableSlots().length + '');
    return true;
}

/** Selects the next piece that is not legendary, or one that is released. */
function selectNext(available: JQuery<HTMLElement>): boolean {
    if (available.filter(':not(.selected):not(.legendary),[canBeSold]').length === 0) return false;
    available.filter(':not(.selected):not(.legendary):not(.mythic),[canBeSold]')[0].click();
    return true;
}

/** Marks the legendary pieces that may go; false when there is none to sell. */
function releaseSetPieces(sale: Sale, available: JQuery<HTMLElement>): boolean {
    const pieces = available.toArray().map((slot) => safeJsonParse<ArmorPiece | null>($(slot).attr('data-d'), null));
    for (const index of findSparePieces(pieces, sale.playerClass)) {
        available[index].setAttribute('canBeSold', '');
    }
    return findArmorList().find('[canBeSold]:not([menuSellLocked]):not(.mythic)').length > 0;
}

function scheduleNextStep(sale: Sale): void {
    afterRandomPause(() => sellStep(sale), 300, 700);
}

function sellStep(sale: Sale): void {
    if (isSaleAbandoned()) {
        endSale();
        return;
    }
    const available = findSellableSlots();
    const endMessageId = findEndMessageId(sale, available.length);
    if (endMessageId !== null) {
        endSaleWithMessage(sale, endMessageId);
        return;
    }
    if (sellSelected(sale, available) || selectNext(available)) {
        scheduleNextStep(sale);
        return;
    }
    if (!releaseSetPieces(sale, available)) {
        logHHAuto('no more items for sale');
        endSaleWithMessage(sale, "menuSoldMessageReachNB");
        return;
    }
    scheduleNextStep(sale);
}

/** Sells the amount that stands in the dialog; the auto-loop rests meanwhile. */
export function startSale(getText: GetText): void {
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");

    logHHAuto('start selling common, rare and epic stuff');
    findById("menuSellHide").css("display","none");
    findById("menuSoldHide").css("display","block");

    scrollInventoryToTop();
    const initialCount = findSellableSlots().length;
    const itemsToSell = Number((findById("menuSellNumber")[0] as HTMLInputElement).value);
    findById("menuSoldCurrentCount").html("0/" + itemsToSell);
    findById("menuSoldMessage").html("");
    const playerClass = HeroHelper.getClass() === null ? readShownClass() : HeroHelper.getClass();
    sellStep({ getText, initialCount, itemsToSell, playerClass });
}
