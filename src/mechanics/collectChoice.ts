// collectChoice.ts -- Asks the player which kinds of reward to collect, and
// declares the lists that hold the answer.
//
// The popup is ui/collectChoicePopup.ts, which a feature cannot import. So it is
// handed in with setCollectChoicePopup, in app/stateSetup.ts.
import { defineState } from "../core/state/defineState";
import type { State } from "../core/state/defineState";
import { stringListType } from "../core/state/stateTypes";
import type { RewardsListName } from "../game/gameVariableTypes";

/** The ids of the ticked kinds, as a feature declares and reads them. */
export type CollectList = State<string[]>;

type CollectChoicePopup = (list: CollectList, labelId: string, rewardsListName?: RewardsListName) => void;

/**
 * Every list that picks from the generic reward pool; "copy to all" writes them.
 * Filled while the features' state.ts files load.
 */
export const genericCollectLists: CollectList[] = [];

/**
 * Declares a list that picks from the generic reward pool. Sultry Mysteries
 * picks from a pool of its own -- "progressions" means keys there -- so its list
 * is a plain defineState and takes no part in "copy to all".
 */
export function defineCollectList(key: string): CollectList {
    const list = defineState({ key, kind: "setting", type: stringListType, default: [] });
    genericCollectLists.push(list);
    return list;
}

// Loud guard instead of a silent noop: a missed wiring must not look like a
// player who chose nothing.
let popup: CollectChoicePopup | null = null;

export function setCollectChoicePopup(fn: CollectChoicePopup): void {
    popup = fn;
}

/**
 * Opens the popup for `list`, with the text `labelId` of the language files
 * above it. A feature with a reward list of its own names it in
 * `rewardsListName`, as the game variables call it.
 */
export function askWhatToCollect(list: CollectList, labelId: string, rewardsListName?: RewardsListName): void {
    if (!popup) {
        throw new Error("askWhatToCollect used before setCollectChoicePopup() was called");
    }
    popup(list, labelId, rewardsListName);
}
