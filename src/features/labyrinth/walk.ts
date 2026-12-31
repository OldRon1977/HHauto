// walk.ts -- one step on the labyrinth page: close what is open, take the
// relic, then sweep the floor or enter the chosen hex.

import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { randomPause } from "../../core/randomPause";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { setTimer } from "../../core/timers/timers";
import { AJAX_IDLE_TIMEOUT_MS, waitForGameAnswer } from "../../game/ajaxTracker";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    canClaimRelic,
    findChosenArrow,
    findSweepButton,
    findSweepConfirmButton,
    isClearedNoticeVisible,
    isRelicChoiceOpen,
    readSecondsToReset,
} from "../../game/labyrinthPage";
import { closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import { waitFor } from "../../mechanics/waitFor";
import { showChoice } from "./board";
import { pauseAfterRepeatedDraws } from "./drawPause";
import { claimRelic } from "./relics";
import { editorReload, sweepEnabled } from "./state";

/** Busy or not, or "again": the page has not been left and the next step can follow. */
export type StepResult = boolean | "again";

export async function takeStep(): Promise<StepResult> {
    logHHAuto("On Labyrinth page.");
    // Back on the labyrinth: the team editor let us through.
    editorReload.clear();
    await randomPause(500, 800);
    if (closeRewards()) logDebug('Some rewards popup closed');

    if (isClearedNoticeVisible()) {
        logHHAuto("Labyrinth ended.");
        setTimer('nextLabyrinthTime', readResetSeconds() + randomInterval(7200, 8000));
        return false;
    }

    if (isRelicChoiceOpen()) await claimRelic();
    await randomPause(500, 800);
    if (!await markNextStep()) {
        logHHAuto("Issue to find labyrinth next step button, retry in 60secs.");
        setTimer('nextLabyrinthTime', randomInterval(60, 70));
        return true;
    }

    const sweepButton = findSweepButton();
    const isSweeping = sweepEnabled.read() && sweepButton.length > 0;
    if (!isSweeping && pauseAfterRepeatedDraws()) return false;

    autoLoopEnabled.write(false);
    logDebug("setting autoloop to false");
    try {
        const result = await (isSweeping ? sweepFloor(sweepButton) : enterChosenHex());
        // The page stays: the next step holds the loop again if it clicks, and a
        // run that ends without a click must not leave it off.
        if (result === "again") autoLoopEnabled.write(true);
        return result;
    } catch (error) {
        // jQuery passes on what a click handler of the game throws.
        return retryLater(`The step failed: ${error}`);
    }
}

function logDebug(message: string): void {
    if (debugEnabled.read()) logHHAuto(message);
}

function readResetSeconds(): number {
    const seconds = readSecondsToReset();
    if (seconds !== undefined) return seconds;
    logHHAuto('ERROR: can\'t get labyrinth reset time, default to maxCollectionDelay');
    return ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
}

/** The arrow is already there when the page handler shows the choice. */
async function markNextStep(): Promise<boolean> {
    if (findChosenArrow().length > 0) return true;
    showChoice();
    await randomPause(200, 400);
    return findChosenArrow().length > 0;
}

/**
 * The preview opens with the answer to preview_sweep_laby_floor, the reward
 * popup with the answer to sweep_laby_floor. Measured with the server
 * answering after 3 s: a fixed wait of 1-1.5 s looked for the confirm too
 * early, and the preview stayed open with the loop off.
 */
async function sweepFloor(sweepButton: JQuery<HTMLElement>): Promise<StepResult> {
    logHHAuto("Auto laby sweep enabled, triggering sweep.");
    sweepButton.trigger('click');
    const confirmButton = await waitFor(findSweepConfirmButton, AJAX_IDLE_TIMEOUT_MS);
    if (!confirmButton) return retryLater("Sweep preview did not open");
    logDebug("Confirm sweep.");
    await randomPause(300, 600);
    confirmButton.trigger('click');
    await waitForGameAnswer();
    logDebug("Close sweep reward popup.");
    if (!await waitFor(closeRewards, AJAX_IDLE_TIMEOUT_MS, 300)) return retryLater("Sweep brought no reward");
    await randomPause(800, 1300);
    return "again";
}

function retryLater(reason: string): true {
    logHHAuto(`${reason}, retry in 60secs.`);
    setTimer('nextLabyrinthTime', randomInterval(60, 70));
    autoLoopEnabled.write(true);
    return true;
}

/** A fight or a shrine leaves the page, a treasure opens a reward popup. */
async function enterChosenHex(): Promise<StepResult> {
    findChosenArrow().trigger('click');
    await randomPause(500, 800);
    // Close the reward popup or wait until it opens.
    for (let i = 0; i < 3; i++) {
        const hasClosed = closeRewards();
        await randomPause(800, 1300);
        if (hasClosed) return "again";
    }
    return true;
}

/**
 * Closes one popup. The relic choice has the id of the reward popup, and its
 * claim buttons are blue like the OK button: closing it would claim the
 * leftmost relic (#1716). claimRelic closes it after the right claim.
 */
function closeRewards(): boolean {
    return closeRewardPopupIfAny() // labyrinth coins
        || (!canClaimRelic() && closeRewardPopupIfAny(true, 'labyrinth_reward_popup')) // treasure, sweep
        || closeRewardPopupIfAny(true, 'confirmation_popup') // no girl to heal
        || closeRewardPopupIfAny(true, 'heal_girl_labyrinth_popup');
}
