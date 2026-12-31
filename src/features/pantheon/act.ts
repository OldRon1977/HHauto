// act.ts -- walks to the next temple's fight, or sets the timer.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { findFightButton, readChosenTempleId, readNextTempleId } from "../../game/pantheonPage";
import { waitForEnergy } from "../../mechanics/energyTimer";
import { incrementPantheonDailyGoal, isPantheonDailyGoal } from "../../mechanics/pantheonDailyGoal";
import { blockPlannedSpending } from "../../mechanics/paranoiaSpendings";
import { isTimeToFight } from "./decide";
import { readFightConditions } from "./read";
import { isRunOngoing, pantheonEnabled, worshipRunThreshold } from "./state";

/** For a page without a fight. Worship planned before the rest would ignore the timer, so it is blocked. */
function goHomeForHalfAnHour(): void {
    setTimer("nextPantheonTime", randomInterval(30 * 60, 35 * 60));
    blockPlannedSpending("worship");
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
}

function goToNextTemple(): void {
    if (worshipRunThreshold.read() > 0) isRunOngoing.write(true);
    const templeId = readNextTempleId();
    if (templeId === null) {
        logHHAuto("Issue to find templeID, retry in half an hour.");
        goHomeForHalfAnHour();
        return;
    }
    logHHAuto("Going to fight Temple : " + templeId);
    if (incrementPantheonDailyGoal()) logHHAuto("Increment pantheon daily goals");
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDPantheonPreBattle"), { id_opponent: templeId });
}

function startFight(): void {
    const templeId = readChosenTempleId();
    logHHAuto("Go and fight temple :" + templeId);
    const fightButton = findFightButton(templeId);
    if (fightButton.length === 0) {
        logHHAuto("Issue to find temple battle button, retry in half an hour.");
        goHomeForHalfAnHour();
        return;
    }
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");
    fightButton[0].click();
}

/** One step towards the fight per page. */
function fight(): void {
    logHHAuto("Performing auto Pantheon.");
    const page = getPage();
    if (page === ConfigHelper.getHHScriptVars("pagesIDPantheon")) {
        goToNextTemple();
    } else if (page === ConfigHelper.getHHScriptVars("pagesIDPantheonPreBattle")) {
        startFight();
    } else {
        logHHAuto("Switching to pantheon screen.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDPantheon"));
    }
}

export function returnToPantheon(): void {
    if (!pantheonEnabled.read() && !isPantheonDailyGoal()) return;
    logHHAuto("Go back to Pantheon arena after Pantheon temple.");
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDPantheon"), {}, randomInterval(2000, 4000));
}

/** Returns whether the script is busy: it is on its way to a fight. */
export function fightOrWait(): boolean {
    const conditions = readFightConditions();
    logHHAuto("Remaining worship : " + conditions.worship);
    if (isTimeToFight(conditions)) {
        fight();
        return true;
    }
    if (isTimeToFight({ ...conditions, isBoosterMissing: false })) {
        logHHAuto("Time for pantheon but no booster equipped");
    }
    if (conditions.isTimerExpired) {
        if (isRunOngoing.read()) isRunOngoing.write(false);
        waitForEnergy("nextPantheonTime", "worship");
    }
    return false;
}
