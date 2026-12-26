// conflicts.ts -- mythic boosters the game refuses next to an equipped one:
// remembering them, and closing the game's popup.

import { findBoosterConflictText } from "../../game/market";
import { readEquippedBoosters } from "../../mechanics/equippedBoosters";
import { closeGamePopup } from "../../mechanics/gamePopup";
import { waitFor } from "../../mechanics/waitFor";
import { isRefusalStanding } from "./decide";
import { mythicConflicts } from "./state";

const POPUP_WAIT_MS = 2000;
const POPUP_POLL_MS = 400;

/** "leftOpen": the popup would not close in place; a reload clears it. */
export type ConflictPopup = "none" | "closed" | "leftOpen";

/** The equipped mythics, which the memory is keyed by. */
export function readEquippedMythicIdentifiers(): Set<string> {
    return new Set(
        readEquippedBoosters().mythic
            .map((booster) => booster.item?.identifier)
            .filter((identifier): identifier is string => !!identifier));
}

/** Also forgets a refusal that no longer applies. */
export function isConflictRemembered(identifier: string): boolean {
    const conflicts = mythicConflicts.read() ?? {};
    if (!(identifier in conflicts)) return false;
    if (isRefusalStanding(conflicts[identifier], readEquippedMythicIdentifiers())) return true;
    delete conflicts[identifier];
    mythicConflicts.write(conflicts);
    return false;
}

/** Records a refused equip for the mythics equipped now. */
export function rememberConflict(identifier: string): void {
    const conflicts = mythicConflicts.read() ?? {};
    conflicts[identifier] = Array.from(readEquippedMythicIdentifiers()).sort().join(",");
    mythicConflicts.write(conflicts);
}

/**
 * Looks for the conflict popup after a refused equip and closes it. Polls
 * briefly because the popup renders asynchronously after the AJAX response.
 */
export async function dismissConflictPopup(): Promise<ConflictPopup> {
    const conflictText = await waitFor(findBoosterConflictText, POPUP_WAIT_MS, POPUP_POLL_MS);
    if (!conflictText) return "none";
    const isClosed = await closeGamePopup("Auto-equip mythic: conflict popup", conflictText, POPUP_WAIT_MS);
    return isClosed ? "closed" : "leftOpen";
}
