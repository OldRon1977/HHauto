// sellLoading.ts -- Loads the armor inventory for the sell dialog, page after
// page, up to the amount the player asked for.
//
// The state belongs to the dialog on the page: a new dialog gets a new loading.
// A run ends at the amount, with the whole inventory, on Stop, when the dialog
// is closed, or when the market answers no more. It is abandoned when the
// dialog is removed from the page.

import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { afterRandomPause } from "../../core/randomPause";
import { startAnswerDeadline } from "../../game/answerDeadline";
import { findById } from "../../game/elementById";
import { captureLoadingAnimation } from "../../game/loadingAnimation";
import { isArmorLoadedOnScroll, lastArmorId, requestArmorPage } from "../../game/market";
import {
    countPagedArmorSlots, findArmorSlots, scrollArmorListToEnd, scrollArmorListToTop,
} from "../../game/marketPage";
import { readArmorInventory } from "../../game/pageData";
import { applyStoredLocks, findSellableSlots } from "./sellLocks";
import { armorIdFromSlotData, parseSellMaxItems, pruneLockOverrides, readSellPresets, storeSellPresets } from "./sellPresets";
import { drawSellTable } from "./sellTable";

const ANSWER_DEADLINE_MS = 8000;

/** The exceptions of items that are no longer in the inventory go. */
function dropSoldOverrides(): void {
    const prefs = readSellPresets();
    const ids: string[] = [];
    findArmorSlots().each(function () {
        const id = armorIdFromSlotData(this.getAttribute('data-d') || '');
        if (id !== null) ids.push(id);
    });
    const pruned = pruneLockOverrides(prefs.lockOverrides, ids);
    if (Object.keys(pruned).length !== Object.keys(prefs.lockOverrides).length)
    {
        prefs.lockOverrides = pruned;
        storeSellPresets(prefs);
    }
}

/** The loading of one sell dialog. */
export function createInventoryLoading(getText: GetText) {
    let isStopRequested = false;
    let isAllLoaded = false;
    let maxItems = Number.POSITIVE_INFINITY;
    // Answers to market_get_armor so far, and whether the last request
    // for a page got none (see loadNextPage).
    let armorPagesAnswered = 0;
    let isStalled = false;
    let loadRun = 0;
    let isLoading = false;
    // Only used when the market does not load on scroll itself.
    let armorCursor = lastArmorId(readArmorInventory());
    //ugly hack
    const loadingAnimation = captureLoadingAnimation();

    function start(): void {
        const field = findById("menuSellMaxItems")[0] as HTMLInputElement;
        const max = parseSellMaxItems(field.value);
        if (max === null || isLoading)
        {
            field.focus();
            return;
        }
        const prefs = readSellPresets();
        prefs.maxItems = field.value.trim();
        storeSellPresets(prefs);
        maxItems = max;
        logHHAuto(`Going to load ${maxItems} items`);
        findById("menuSellStop").css("display","block");
        findById("menuSellHide").css("display","none");

        isStopRequested = false;
        isStalled = false;
        loadRun++;
        isLoading = true;
        loadingAnimation.mute();
        loadNextPage();
    }

    function stop(): void {
        isStopRequested = true;
    }

    function onInventoryAnswer(event: JQuery.TriggeredEvent, request: JQuery.jqXHR, settings: JQuery.AjaxSettings): void {
        const sentData = typeof settings.data === 'string' ? settings.data : '';
        const match = sentData.match(/action=market_get_armor&id_member_armor=(\d+)/);
        if (match === null) return;
        isAllLoaded = request.responseJSON.items.length === 0 && request.responseJSON.success; // No more to load
        armorPagesAnswered++;
        applyStoredLocks();
        if (isLoading)
        {
            afterRandomPause(loadNextPage, 800, 1600);
        }
    }

    function finishLoading(dialog: HTMLDialogElement): void {
        findById("menuSellStop").css("display","none");
        loadingAnimation.restore();
        isLoading = false;
        scrollArmorListToTop();
        // Only with the whole inventory on the page is a missing item a sold one.
        if (isAllLoaded) dropSoldOverrides();
        if (dialog.open)
        {
            findById("menuSellHide").css("display","block");
            drawSellTable(getText);
        }
        else
        {
            logHHAuto('Sell Dialog closed, stopping');
        }
    }

    /** Ends a running loading without touching the list or the dialog. */
    function abandon(): void {
        if (!isLoading) return;
        isLoading = false;
        loadingAnimation.restore();
    }

    function loadNextPage(): void {
        // A step that was scheduled before the loading ended.
        if (!isLoading) return;
        try {
            const oldCount = countPagedArmorSlots();
            findById("menuSellCurrentCount").html(findSellableSlots().length +'');
            if (isAllLoaded) {
                logHHAuto(`No more items to load, currently: ${oldCount}/${maxItems}`);
            } else if (isStalled) {
                logHHAuto(`The market loaded no more items, currently: ${oldCount}/${maxItems}`);
            } else {
                logHHAuto(`Loading items, currently: ${oldCount}/${maxItems}`);
            }
            const dialog = (findById("SellDialog")[0] ?? null) as HTMLDialogElement;
            if (isStopRequested || isAllLoaded || isStalled || oldCount >= maxItems || !dialog.open)
            {
                finishLoading(dialog);
                return;
            }
            if (!isArmorLoadedOnScroll())
            {
                if (armorCursor !== null) requestArmorPage(armorCursor, next => { armorCursor = next; });
            }
            else
            {
                scrollArmorListToEnd();
            }
            // No answer from the market at all: end the loading with what is
            // on the page instead of waiting with the Stop button forever.
            const answeredBefore = armorPagesAnswered;
            const run = loadRun;
            startAnswerDeadline(() => {
                if (isLoading && run === loadRun && armorPagesAnswered === answeredBefore)
                {
                    isStalled = true;
                    loadNextPage();
                }
            }, ANSWER_DEADLINE_MS);
        } catch (err) {
            logHHAuto('Error during armor item fetch, restoring animations: ' + err);
            loadingAnimation.restore();
            isLoading = false;
            findById("menuSellStop").css("display","none");
        }
    }

    return { start, stop, abandon, onInventoryAnswer };
}
