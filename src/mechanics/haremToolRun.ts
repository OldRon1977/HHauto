// haremToolRun.ts -- What a run of the harem tools keeps between the pages.
//
// A run gives one girl, a list of girls or a team what the player chose. It goes
// from girl page to girl page and to the quests in between, so everything it
// needs is stored. While toolMode is stored a run is under way: the loop is off
// then, and the start of a page leaves it off (Service/StartService.ts).
//
// Declares the values. config/HHStoredVars.ts loads this file, so that they are
// registered whoever else imports them.
//
// Used by: Module/harem/HaremGirl.ts,
//          Module/TeamModule.ts, Service/WorkPause.ts,
//          Service/AutoLoopPageHandlers.ts, features/haremList,
//          features/girlPage, mechanics/haremToolMessage.ts
import { logHHAuto } from "../core/log/log";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { lastAction } from "../core/scheduler/lastAction";
import { defineState } from "../core/state/defineState";
import { booleanType, isRecord, jsonType, numberType, stringListType, textType } from "../core/state/stateTypes";
import type { TeamData } from "./TeamData";

/** Whether the player wants the harem tools on the harem page and the girl page. */
export const haremToolsEnabled = defineState({
    key: "Setting_showHaremTools",
    kind: "setting",
    type: booleanType,
    default: true,
    menu: {},
});

/** What a run gives; "levelup" is every grade and every level, for a team. */
export type ToolAction = "affection" | "experience" | "equipment" | "skills" | "levelup";

/** What the girls get: a ToolAction. */
export const toolAction = defineState({ key: "Temp_haremGirlActions", kind: "session", type: textType });

/** "girl", "list" (toolGirlIds) or "team" (toolTeam). */
export const toolMode = defineState({ key: "Temp_haremGirlMode", kind: "session", type: textType });

/** The girls of a list run. The end of a run keeps them, the next one overwrites them. */
export const toolGirlIds = defineState({ key: "Temp_filteredGirlsList", kind: "session", type: stringListType });

/** Whether a girl gets as much as she can take, not only up to her next grade or awakening. */
export const toolGoesToEnd = defineState({ key: "Temp_haremGirlEnd", kind: "session", type: booleanType });

/** Whether the last grade of a girl is paid for, too. */
export const toolPaysLastGrade = defineState({ key: "Temp_haremGirlPayLast", kind: "session", type: booleanType });

/** The level at which a run for one girl stops. */
export const toolLevelLimit = defineState({ key: "Temp_haremGirlLimit", kind: "session", type: numberType });

/** The player's money when the run began, to show what it has cost; 0 when not noted. */
export const toolMoneyAtStart = defineState({ key: "Temp_haremMoneyOnStart", kind: "session", type: numberType, default: 0 });

// Only checked for being an object: the script writes it whole.
export const toolTeam = defineState({
    key: "Temp_haremTeam",
    kind: "session",
    type: jsonType((value): value is TeamData => isRecord(value)),
});

/** Scrolls spent on a girl's skills, by rarity and girl id. */
export type SpentScrolls = Record<string, Record<string, number>>;

export const toolSpentScrolls = defineState({
    key: "Temp_haremTeamScrolls",
    kind: "cache",
    type: jsonType((value): value is SpentScrolls => isRecord(value)),
});

/** What the player chose under "Stuff Team". */
export interface StuffTeamSettings {
    /** The text of the input field. */
    moneyToKeep: string;
    resetMythicGirls: boolean;
    resetLegendaryGirls: boolean;
    resetEpicGirls: boolean;
    resetRareGirls: boolean;
    resetCommonGirls: boolean;
}

export const stuffTeamSettings = defineState({
    key: "Temp_haremTeamSettings",
    kind: "session",
    type: jsonType((value): value is StuffTeamSettings => isRecord(value)),
});

const TOOL_ACTION = "haremGirl";

/** Notes the run as the last action, so that no block goes on in its place. */
export function markToolAction(): void {
    lastAction.write(TOOL_ACTION);
}

/** Forgets the run and lets the loop go on. Also for a run that failed or that
 *  the player walked away from. */
export function endHaremToolRun(): void {
    for (const value of [
        toolAction, toolMode, toolGoesToEnd, toolPaysLastGrade, toolLevelLimit,
        toolMoneyAtStart, toolTeam, toolSpentScrolls, stuffTeamSettings,
    ]) {
        value.clear();
    }
    autoLoopEnabled.write(true);
    logHHAuto("endHaremToolRun: re-enabling autoLoop.");
    if (lastAction.read() === TOOL_ACTION) lastAction.write("none");
}
