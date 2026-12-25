// collectChoice.ts -- Asks the player which kinds of reward to collect.
//
// The popup lives above the layers (Helper/StorageHelper.ts, its texts in
// Helper/LanguageHelper.ts), which a feature cannot import. So it is handed in
// with setCollectChoicePopup, in config/HHStoredVars.ts.

type CollectChoicePopup = (listKey: string, labelId: string, rewardsListName?: string) => void;

// Loud guard instead of a silent noop: a missed wiring must not look like a
// player who chose nothing.
let popup: CollectChoicePopup | null = null;

export function setCollectChoicePopup(fn: CollectChoicePopup): void {
    popup = fn;
}

/**
 * Opens the popup for the list stored under `listKey` (the full key), with the
 * text `labelId` of the language files above it. A feature with a reward list
 * of its own names it in `rewardsListName`, as the game variables call it.
 */
export function askWhatToCollect(listKey: string, labelId: string, rewardsListName?: string): void {
    if (!popup) {
        throw new Error("askWhatToCollect used before setCollectChoicePopup() was called");
    }
    popup(listKey, labelId, rewardsListName);
}
