// ui.ts -- the compact list of daily goals and the mark of a pantheon goal.

import { logHHAuto } from "../../core/log/log";
import { findWorshipData, hasDailyGoalMark, removeDailyGoalsAdHeight } from "../../game/dailyGoalsPage";
import { isPantheonDailyGoal } from "../../mechanics/pantheonDailyGoal";
import { compactDailyGoalsEnabled } from "./state";

export function addStyles(): void {
    removeDailyGoalsAdHeight();
    if (!compactDailyGoalsEnabled.read()) return;
    const list = '#daily_goals .daily-goals-container .daily-goals-left-part .daily-goals-objectives-container';
    GM_addStyle(list + ' {'
        + 'flex-wrap:wrap;'
        + 'padding: 5px;'
    + '}');
    GM_addStyle(list + ' .daily-goals-objective .daily-goals-objective-reward .daily_goals_potion_icn {'
        + 'background-size: 20px;'
        + 'height: 30px;'
    + '}');
    GM_addStyle(list + ' .daily-goals-objective .daily-goals-objective-reward > p {'
        + 'margin-top: 0;'
    + '}');
    GM_addStyle(list + ' .daily-goals-objective {'
        + 'width:49%;'
        + 'margin-bottom:5px;'
    + '}');
    GM_addStyle(list + ' .daily-goals-objective .daily-goals-objective-status .objective-progress-bar {'
        + 'height: 20px;'
        + 'width: 11.1rem;'
    + '}');
    GM_addStyle(list + ' .daily-goals-objective .daily-goals-objective-status .objective-progress-bar > p {'
        + 'font-size: 0.7rem;'
    + '}');
    GM_addStyle(list + ' .daily-goals-objective .daily-goals-objective-reward {'
        + 'height: 40px;'
        + 'width: 40px;'
    + '}');
    GM_addStyle(list + ' p {'
        + 'overflow: hidden;'
        + 'text-overflow: ellipsis;'
        + 'white-space: nowrap;'
        + 'max-width: 174px;'
        + 'font-size: 0.7rem;'
    + '}');
}

/** Marks the worship energy while a pantheon daily goal is open. */
export function addMarks(): void {
    if (!isPantheonDailyGoal()) return;
    const worship = findWorshipData();
    if (worship.length === 0 || hasDailyGoalMark(worship)) return;
    logHHAuto('displayPantheon');
    GM_addStyle('#worship_data .daily_goals_potion_icn.hhauto {'
        + 'background-size: 15px;'
        + 'width: 15px;'
        + 'height: 15px;'
        + 'left: 4px;'
        + 'top: -4px;'
        + 'position: absolute;'
        + '}');
    // TODO translation
    worship.append($(`<i class="daily_goals_potion_icn general_potion_icn hhauto" title="Have daily goal"></i>`));
}
