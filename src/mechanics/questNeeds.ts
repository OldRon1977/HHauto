// questNeeds.ts -- whether the main quest is played and what it is waiting for.
//
// The values stand here and not in a feature because the troll fight answers to
// them as well: a step can demand a battle. The quest, the pipeline and the
// battle page still use them by their keys, so config/HHStoredVars.ts loads
// this file.

import { defineState } from "../core/state/defineState";
import { booleanType, textType } from "../core/state/stateTypes";

/**
 * "none", "battle", or an amount with its unit in front: "$" money, "*" quest
 * energy, "P" fight energy. features/quest/act.ts writes some further words.
 */
export const questRequirement = defineState({
    key: "Temp_questRequirement", kind: "session", type: textType, default: "none",
});

export const questEnabled = defineState({
    key: "Setting_autoQuest", kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => questRequirement.clear() },
});

/** The quest needs a battle against the last troll, whatever the player's choice of the troll is. */
export const isQuestBattleWanted = defineState({
    key: "Temp_autoTrollBattleSaveQuest", kind: "session", type: booleanType,
});
