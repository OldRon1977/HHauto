// paymentPopup.ts -- the elements of the shop popup that the "+" in the header
// opens, and the free bundles in it.

const BUNDLE_TABS_CONTAINER = "#common-popups .payments-wrapper .payment-tabs";
// `.stepup_offers` measured on a live account 2026-09-09: the tab bar carries
// nine tabs, and the step-up ladder's first rung is an enabled free claim (25
// combativity on that account). Without the class here the tab is never
// clicked.
const BUNDLE_TABS = '.starter_offers, .event_bundles, .special_offers, .period_deal, .stepup_offers';
const SUB_TABS = "#common-popups .payments-wrapper .content-container .subtabs-container .card-container";
// The free claim is `.free-buy-button-shop`, and the colour class rides along
// with the tab's design: `blue_button_L` under special_offers and period_deal,
// `purple_button_L` under stepup_offers. Keying on the colour skipped the
// step-up rung; `[price='0.00']:enabled` still keeps paid and already-claimed
// buttons out.
const FREE_BUTTONS = "#common-popups .payments-wrapper .bundle .bundle-offer-price .free-buy-button-shop:enabled[price='0.00']";
// `.period_deal` names a *tab* in the payment-tabs bar, not an ancestor of the
// timer -- the timer lives under whichever `.content-container` is currently
// shown for the active tab (mirrors the `:visible` pattern
// readSecondsToReset (labyrinthPage.ts) uses for its own reset timer).
const VISIBLE_TIMERS = "#popup-payment-container .content-container:visible .shop-timer span[rel=expires]";

/** The "+" beside the currencies in the header. */
export function findShopPlusButton(): JQuery<HTMLElement> {
    return $("header .currency .reversed_tooltip");
}

export function findBundleTabs(): JQuery<HTMLElement> {
    return $(BUNDLE_TABS, $(BUNDLE_TABS_CONTAINER));
}

export function findBundleSubTabs(): JQuery<HTMLElement> {
    return $(SUB_TABS);
}

export function findFreeBundleButtons(): JQuery<HTMLElement> {
    return $(FREE_BUTTONS);
}

/** The shop's close button is a <close class="closable"> element (measured):
 * a click on `.close_cross` left the shop open over the page, with and without
 * a slow server. */
export function findShopCloseElement(): JQuery<HTMLElement> {
    return $("#common-popups close.closable, #common-popups .close_cross").first();
}

/** The texts of the countdowns on the visible tab. */
export function readVisibleBundleTimerTexts(): string[] {
    return $(VISIBLE_TIMERS).toArray().map((timer) => $(timer).text());
}
