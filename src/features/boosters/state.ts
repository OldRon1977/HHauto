// state.ts -- the slot plan, the mythic priority list and the refused mythics.
// The switch for equipping is in mechanics/equippedBoosters.ts.

import { defineState } from "../../core/state/defineState";
import { isRecord, jsonType, textType } from "../../core/state/stateTypes";
import { MYTHIC_LIST_PATTERN, MYTHIC_LIST_RE } from "./mythicList";

// Kept as text: listType would drop what it cannot read, but an unreadable
// plan is replaced as a whole.
const listTextType = { ...textType, valueType: "List" };

/** One code per normal slot, read by parseSlotPlan (decide.ts). */
export const slotPlan = defineState({
    key: "Setting_autoEquipBoostersSlots",
    kind: "setting",
    type: listTextType,
    default: "B1;B2;B3;B4",
    menu: { pattern: "B[1-4](;B[1-4]){0,3}" },
});

/** Read by parseMythicList (mythicList.ts). */
export const mythicPriority = defineState({
    key: "Setting_autoEquipMythicBooster",
    kind: "setting",
    type: listTextType,
    default: "",
    isValid: MYTHIC_LIST_RE,
    menu: { pattern: MYTHIC_LIST_PATTERN },
});

/**
 * Mythic boosters the game refused with a conflict popup, by identifier, with
 * the mythics equipped at that moment (conflicts.ts).
 *
 * Persistent, because this is learned: the game does not state what a mythic
 * booster does -- every stat field on a mythic item is 0, unlike the legendary
 * boosters -- so which ones clash is only found out by being refused, and each
 * refusal costs a request, a popup and possibly a page reload. An entry is
 * dropped once a booster it names is no longer equipped.
 */
export const mythicConflicts = defineState({
    key: "Temp_mythicEquipConflicts",
    kind: "persistent",
    type: jsonType((value): value is Record<string, string> =>
        isRecord(value) && Object.values(value).every((item) => typeof item === "string")),
});
