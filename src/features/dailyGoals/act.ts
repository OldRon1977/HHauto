// act.ts -- claims the chests of the daily goals and remembers the open goals.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { afterRandomPause } from "../../core/randomPause";
import { resumeAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { readDailyGoals } from "../../game/pageData";
import { gotoPage } from "../../game/PageNavigationService";
import { openDailyGoals } from "../../mechanics/pantheonDailyGoal";
import { findUnwantedRewardType, isLastChance, selectSupportedGoals } from "./decide";
import { readClaimableChests, readPotionsCount, readSecondsUntilNewGoals } from "./read";
import type { Chest } from "./read";
import { dailyGoalsCollectables } from "./state";

function selectButtons(chests: Chest[], secondsUntilNewGoals: number): HTMLElement[] {
    const wanted = dailyGoalsCollectables.read();
    const maxRemaining = ConfigHelper.getHHScriptVars("dailyRewardMaxRemainingTime");
    const buttons: HTMLElement[] = [];
    for (const { button, tier, rewards } of chests) {
        if (isLastChance(secondsUntilNewGoals, maxRemaining)) {
            logHHAuto("Force adding for collection chest n° " + tier);
            buttons.push(button);
            continue;
        }
        const unwanted = findUnwantedRewardType(rewards, wanted);
        if (unwanted !== null) {
            logHHAuto(`Not adding for collection chest n° ${tier} because ${unwanted} is not in immediate collection list.`);
            continue;
        }
        buttons.push(button);
        logHHAuto("Adding for collection chest n° " + tier);
    }
    return buttons;
}

/** Returns whether the script is busy: the page is changing or chests are being clicked. */
export function collectDailyGoals(): boolean {
    const dailyGoalsPage = ConfigHelper.getHHScriptVars("pagesIDDailyGoals");
    if (getPage() !== dailyGoalsPage) {
        logHHAuto("Switching to Daily Goals screen.");
        gotoPage(dailyGoalsPage);
        return true;
    }
    try {
        logHHAuto("Checking Daily Goals for collectable rewards. Setting autoloop to false");
        autoLoopEnabled.write(false);
        const secondsUntilNewGoals = readSecondsUntilNewGoals();
        const buttons = selectButtons(readClaimableChests(), secondsUntilNewGoals);

        if (buttons.length === 0 && !(readPotionsCount() < 100)) {
            logHHAuto("No Daily Goals reward to collect.");
            setTimer('nextDailyGoalsCollectTime', secondsUntilNewGoals + randomInterval(3600, 4000));
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            return false;
        }
        function collectDailyGoalsRewards() {
            const button = buttons.shift();
            if (button) {
                logHHAuto("Collecting chest n° " + button.getAttribute('tier'));
                button.click();
                afterRandomPause(collectDailyGoalsRewards, 300, 500);
            } else {
                logHHAuto("Daily Goals collection finished.");
                setTimer('nextDailyGoalsCollectTime', randomInterval(30 * 60, 35 * 60));
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            }
        }
        collectDailyGoalsRewards();
        return true;
    } catch (err) {
        // The thrown value may be a primitive or a plain object, so the
        // message is extracted defensively rather than destructured -- a
        // destructure would itself throw.
        const errMessage = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR during daily goals run: ${errMessage}, retry in 1h`);
        setTimer('nextDailyGoalsCollectTime', randomInterval(3600, 4000));
        // Every other way out leaves the page, which starts the loop again.
        resumeAutoLoop();
        return false;
    }
}

let isRememberingUsedUp = false;

/** Once per page load, whatever the page it is first called on. */
export function rememberOpenGoalsOnce(): void {
    if (isRememberingUsedUp) return;
    isRememberingUsedUp = true;
    // Without the game's list nothing is written: an empty list in place of the
    // remembered goals would hide a pantheon goal until the next visit.
    const goals = readDailyGoals();
    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDDailyGoals") || !goals) return;

    const supported = selectSupportedGoals(goals, [
        ConfigHelper.getHHScriptVars("pagesURLChampionsMap"),
        ConfigHelper.getHHScriptVars("pagesURLPantheon"),
    ]);
    openDailyGoals.write(supported);
    logHHAuto("Daily Goals", supported);
}
