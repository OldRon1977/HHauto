// questNeeds.ts -- whether quests are played, what the quest is waiting for, and
// the quest energy the player keeps.
//
// The values stand here and not in a feature because others answer to them as
// well: the troll fight (a step can demand a battle), the ticket purchase of
// the champions, the missions and the plan before a rest.
// app/stateSetup.ts loads this file, so that they are registered whoever
// else imports it.

import { defineState } from "../core/state/defineState";
import { booleanType, numberType, textType } from "../core/state/stateTypes";
import { ConfigHelper } from "../game/ConfigHelper";

/**
 * "none", "battle", or an amount with its unit in front: "$" money, "*" quest
 * energy, "P" fight energy. features/quest/act.ts writes some further words.
 */
export const questRequirement = defineState({
    key: "Temp_questRequirement", kind: "session", type: textType, default: "none",
});

/** The main quests. */
export const questEnabled = defineState({
    key: "Setting_autoQuest", kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => questRequirement.clear() },
});

export const sideQuestsEnabled = defineState({
    key: "Setting_autoSideQuest", kind: "setting", type: booleanType, default: false, menu: {},
});

/** The quest energy to keep. */
export const questThreshold = defineState({
    key: "Setting_autoQuestThreshold", kind: "setting", type: numberType, default: 0,
    menu: { pattern: "[1-9]?[0-9]" },
});

/** The quest needs a battle against the last troll, whatever the player's choice of the troll is. */
export const isQuestBattleWanted = defineState({
    key: "Temp_autoTrollBattleSaveQuest", kind: "session", type: booleanType,
});

/** Whether the player has the side quests on, in a game that has them. */
export function areSideQuestsWanted(): boolean {
    return Boolean(ConfigHelper.getHHScriptVars("isEnabledSideQuest", false)) && sideQuestsEnabled.read();
}

export function isAnyQuestEnabled(): boolean {
    return questEnabled.read() || areSideQuestsWanted();
}
