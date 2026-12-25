// pantheonDailyGoal.ts
//
// The daily goal for pantheon fights: while one is open, the Pantheon is fought
// for it. Pantheon, GenericBattle, InfoService and the pipeline ask for it, so
// it stands here and not in the daily goals feature, which only fills the list.
//
// Declares the switch and the list. config/HHStoredVars.ts loads this file,
// so that they are registered whoever else imports it.
import { defineState } from "../core/state/defineState";
import { booleanType, jsonType } from "../core/state/stateTypes";
import { ConfigHelper } from "../game/ConfigHelper";
import type { KKDailyGoal } from "../game/types/KKDailyGoal";

const pantheonDailyGoalEnabled = defineState({
    key: "Setting_autoDailyGoals",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/** The open daily goals the script supports, as last seen on their page. */
export const openDailyGoals = defineState({
    key: "Temp_dailyGoalsList",
    kind: "cache",
    // current and max are not checked for being numbers on purpose: one goal
    // with another type would discard the whole list.
    type: jsonType((value): value is KKDailyGoal[] =>
        Array.isArray(value) && value.every((goal) => isObject(goal) && isObject(goal.progress_data))),
});

function findOpenPantheonGoals(goals: KKDailyGoal[]): KKDailyGoal[] {
    const pantheon = ConfigHelper.getHHScriptVars("pagesURLPantheon");
    return goals.filter((goal) => goal.anchor === pantheon && goal.progress_data.current < goal.progress_data.max);
}

export function isPantheonDailyGoal(): boolean {
    return pantheonDailyGoalEnabled.read() && findOpenPantheonGoals(openDailyGoals.read() ?? []).length > 0;
}

/** Counts one fight for every open pantheon goal; false when there is none. */
export function incrementPantheonDailyGoal(): boolean {
    if (!pantheonDailyGoalEnabled.read()) return false;
    const goals = openDailyGoals.read() ?? [];
    const found = findOpenPantheonGoals(goals);
    if (found.length === 0) return false;
    for (const goal of found) goal.progress_data.current += 1;
    openDailyGoals.write(goals);
    return true;
}
