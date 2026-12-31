// myHeroTabs.ts -- the My Hero section of the market page.
//
// It has a tab strip of its own (.my-hero-switch-tab: booster, armor,
// player-stats), separate from the merchant's five .market-menu-switch-tab
// tabs that readOpenTab (marketPage.ts) reads. The page opens on Boosters
// (measured; no URL parameter picks the tab).

const findArmorTab = () => $('.my-hero-switch-tab[type="armor"]');

export function hasArmorTab(): boolean {
    return findArmorTab().length > 0;
}

export function isArmorTabOpen(): boolean {
    return findArmorTab().hasClass('active');
}

export function clickArmorTab(): void {
    findArmorTab().first().trigger('click');
}

/** The section swaps its tabs without a page load. Runs at the click, before the tab has changed. */
export function onTabClick(callback: () => void): void {
    $(document).on('click', '.my-hero-switch-tab', callback);
}

/**
 * The row with the game's own Level-up and Equip buttons on the armor tab.
 *
 * shop.html carries two separate equipment UIs (measured on the live page).
 * The merchant tree (#shops .shop-container #equipement-tab-container) holds
 * `#player-inventory.armor` with every owned item, but is not rendered at all
 * -- every node in it measures 0x0. The visible one is the My Hero tree.
 * Anchoring to the inventory container puts a button in the dead tree, where
 * it exists but can never be clicked.
 */
export function findArmorActions(): JQuery<HTMLElement> {
    return $('#my-hero-equipement-tab-container .bottom-container');
}
