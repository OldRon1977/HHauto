// state.ts -- the switch for the side quests and what is stored at the end of
// the main quests. The switch for the main quests and what a quest waits for
// are in mechanics/questNeeds.ts.

import { defineState } from "../../core/state/defineState";
import { booleanType, isRecord, jsonType, numberType } from "../../core/state/stateTypes";
import type { MainQuestState } from "../../game/questPage";

export const sideQuestsEnabled = defineState({
    key: "Setting_autoSideQuest", kind: "setting", type: booleanType, default: false, menu: {},
});

/** Where the game stood when the main quests ran out. For this tab, like the timer of the pause. */
export const endOfMainQuests = defineState({
    key: "Temp_questEndSeen",
    kind: "session",
    type: jsonType((value): value is MainQuestState =>
        isRecord(value) && typeof value.id_quest === "number" && typeof value.current_url === "string"),
});

/** The quest a new world starts with, until the game's own id_quest is there. */
export const nextWorldQuest = defineState({ key: "Temp_questNextWorld", kind: "cache", type: numberType });
