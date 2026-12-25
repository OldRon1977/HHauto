// plusEventPage.ts -- the chest on the tab of a regular event (event.html).

/** The button that collects the chest, empty as long as it cannot be collected. */
export function findEventChestButton() {
    return $('#extra-rewards-claim-btn:not([disabled])');
}
